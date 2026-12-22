import {
  getFigmaWriteReceipt, takeFigmaSnapshot, undoFigmaWrite,
} from '../figmaWriteSnapshot';

type FakeVariable = {
  id: string; name: string; variableCollectionId: string; resolvedType: string; valuesByMode: Record<string, any>;
  description: string; scopes: string[]; codeSyntax: Record<string, string>; hiddenFromPublishing: boolean; key: string;
  setValueForMode: (mode: string, v: any) => void; remove: () => void;
  setVariableCodeSyntax: jest.Mock; removeVariableCodeSyntax: jest.Mock;
};

let variables: FakeVariable[] = [];
let collections: any[] = [];
let paintStyles: any[] = [];
let idCounter = 0;

function makeVariable(name: string, collectionId: string, values: Record<string, any>): FakeVariable {
  idCounter += 1;
  const v: FakeVariable = {
    id: `VariableID:${idCounter}`,
    key: `key-${idCounter}`,
    name,
    variableCollectionId: collectionId,
    resolvedType: 'COLOR',
    valuesByMode: { ...values },
    description: '',
    scopes: ['ALL_SCOPES'],
    codeSyntax: {},
    hiddenFromPublishing: false,
    setValueForMode(mode, value) { v.valuesByMode = { ...v.valuesByMode, [mode]: value }; },
    remove() { variables = variables.filter((x) => x !== v); },
    setVariableCodeSyntax: jest.fn(),
    removeVariableCodeSyntax: jest.fn(),
  };
  variables.push(v);
  return v;
}

function makeCollection(id: string, name: string, modes: string[]) {
  const c: any = {
    id,
    name,
    modes: modes.map((m) => ({ modeId: m, name: m })),
    remove() {
      collections = collections.filter((x) => x !== c);
      variables = variables.filter((v) => v.variableCollectionId !== id);
    },
    removeMode(modeId: string) { c.modes = c.modes.filter((m: any) => m.modeId !== modeId); },
    renameMode(modeId: string, newName: string) { c.modes.find((m: any) => m.modeId === modeId).name = newName; },
  };
  collections.push(c);
  return c;
}

const red = {
  r: 1, g: 0, b: 0, a: 1,
};
const blue = {
  r: 0, g: 0, b: 1, a: 1,
};

beforeEach(() => {
  variables = [];
  collections = [];
  paintStyles = [];
  idCounter = 0;
  const f: any = global.figma;
  f.variables.getLocalVariablesAsync = jest.fn(async () => [...variables]);
  f.variables.getLocalVariableCollectionsAsync = jest.fn(async () => [...collections]);
  f.variables.getVariableByIdAsync = jest.fn(async (id: string) => variables.find((v) => v.id === id) ?? null);
  f.variables.getVariableCollectionByIdAsync = jest.fn(async (id: string) => collections.find((c) => c.id === id) ?? null);
  f.variables.createVariable = jest.fn((name: string, collection: any) => makeVariable(name, collection.id, {}));
  f.getLocalPaintStylesAsync = jest.fn(async () => [...paintStyles]);
  f.getLocalTextStylesAsync = jest.fn(async () => []);
  f.getLocalEffectStylesAsync = jest.fn(async () => []);
  f.getStyleByIdAsync = jest.fn(async (id: string) => paintStyles.find((s) => s.id === id) ?? null);
});

describe('figmaWriteSnapshot', () => {
  it('reports created, updated and removed variables after a write', async () => {
    makeCollection('c1', 'semantic', ['m1']);
    const kept = makeVariable('bg', 'c1', { m1: red });
    makeVariable('old', 'c1', { m1: red });
    const id = await takeFigmaSnapshot();

    kept.setValueForMode('m1', blue);
    variables.find((v) => v.name === 'old')!.remove();
    makeVariable('fg', 'c1', { m1: blue });

    const receipt = await getFigmaWriteReceipt(id);
    expect(receipt?.created.map((i) => i.name)).toEqual(['fg']);
    expect(receipt?.updated.map((i) => i.name)).toEqual(['bg']);
    expect(receipt?.removed.map((i) => i.name)).toEqual(['old']);
    expect(receipt?.updated[0].collection).toBe('semantic');
  });

  it('turns Undo off when the write removed a variable, because it could only come back with a new id', async () => {
    makeCollection('c1', 'semantic', ['m1']);
    const target = makeVariable('base', 'c1', { m1: red });
    makeVariable('alias', 'c1', { m1: { type: 'VARIABLE_ALIAS', id: target.id } });
    const id = await takeFigmaSnapshot();
    target.remove();

    const receipt = await getFigmaWriteReceipt(id);
    expect(receipt).toMatchObject({ canUndo: false, undoBlockedReason: 'removed' });
    expect(await undoFigmaWrite(id)).toBeNull();
    expect(variables.map((v) => v.name)).toEqual(['alias']);
  });

  it('undo puts values back and removes what the write created, keeping every id', async () => {
    makeCollection('c1', 'semantic', ['m1']);
    const kept = makeVariable('bg', 'c1', { m1: red });
    const target = makeVariable('base', 'c1', { m1: red });
    const alias = makeVariable('alias', 'c1', { m1: { type: 'VARIABLE_ALIAS', id: target.id } });
    const id = await takeFigmaSnapshot();

    kept.setValueForMode('m1', blue);
    kept.name = 'bg-renamed';
    const fg = makeVariable('fg', 'c1', { m1: blue });
    alias.setValueForMode('m1', { type: 'VARIABLE_ALIAS', id: fg.id });
    makeCollection('c2', 'new collection', ['x']);
    makeVariable('in-new', 'c2', { x: blue });
    expect((await getFigmaWriteReceipt(id))?.canUndo).toBe(true);

    const result = await undoFigmaWrite(id);
    expect(result).toEqual({ restored: 2, removed: 2, failed: [] });
    expect(collections.map((c) => c.id)).toEqual(['c1']);
    expect(variables.map((v) => [v.name, v.id])).toEqual([['bg', kept.id], ['base', target.id], ['alias', alias.id]]);
    expect(kept.valuesByMode.m1).toEqual(red);
    expect(alias.valuesByMode.m1).toEqual({ type: 'VARIABLE_ALIAS', id: target.id });
  });

  it('refuses a snapshot that is not the last one', async () => {
    makeCollection('c1', 'semantic', ['m1']);
    const first = await takeFigmaSnapshot();
    await takeFigmaSnapshot();
    expect(await getFigmaWriteReceipt(first)).toBeNull();
    expect(await undoFigmaWrite(first)).toBeNull();
  });

  it('blocks undo when overrides of an extended collection changed', async () => {
    const c = makeCollection('c1', 'brand', ['m1']);
    c.variableOverrides = {};
    const id = await takeFigmaSnapshot();
    c.variableOverrides = { 'VariableID:9': { m1: red } };
    const receipt = await getFigmaWriteReceipt(id);
    expect(receipt).toMatchObject({ canUndo: false, undoBlockedReason: 'overrides' });
    expect(await undoFigmaWrite(id)).toBeNull();
  });

  it('restores a paint style and removes a new one', async () => {
    const style: any = {
      id: 'S:1', name: 'brand/bg', description: '', paints: [{ type: 'SOLID', color: { r: 1, g: 0, b: 0 } }], remove: jest.fn(),
    };
    paintStyles.push(style);
    const id = await takeFigmaSnapshot();
    style.paints = [{ type: 'SOLID', color: { r: 0, g: 0, b: 1 } }];
    const fresh: any = {
      id: 'S:2', name: 'brand/fg', description: '', paints: [], remove: jest.fn(() => { paintStyles = paintStyles.filter((s) => s !== fresh); }),
    };
    paintStyles.push(fresh);

    const receipt = await getFigmaWriteReceipt(id);
    expect(receipt?.created.map((i) => i.name)).toEqual(['brand/fg']);
    expect(receipt?.updated.map((i) => i.name)).toEqual(['brand/bg']);

    await undoFigmaWrite(id);
    expect(fresh.remove).toHaveBeenCalled();
    expect(style.paints[0].color).toEqual({ r: 1, g: 0, b: 0 });
  });
});
