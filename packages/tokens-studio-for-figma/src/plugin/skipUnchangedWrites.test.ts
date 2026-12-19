import { ApplyVariablesStylesOrRawValues } from '@/constants/ApplyVariablesStyleOrder';
import { NodeTokenRefMap } from '@/types/NodeTokenRefMap';
import { defaultTokenValueRetriever } from './TokenValueRetriever';
import setValuesOnNode from './setValuesOnNode';

const values = {
  sizing: '40', spacing: '8', borderRadius: '13.3', itemSpacing: '4', opacity: '50%', minWidth: '10',
};
const data = Object.fromEntries(Object.keys(values).map((key) => [key, key])) as NodeTokenRefMap;

// Counts writes, and removes the variable of a field that gets a raw value like Figma does
function createNode(layoutSizing = 'FIXED') {
  const writes: string[] = [];
  const boundVariables: Record<string, VariableAlias> = {};
  const fields: Record<string, any> = {
    id: '1:1',
    type: 'FRAME',
    layoutMode: 'HORIZONTAL',
    primaryAxisAlignItems: 'MIN',
    layoutSizingHorizontal: layoutSizing,
    layoutSizingVertical: layoutSizing,
    width: 1,
    height: 1,
    paddingLeft: 0,
    paddingRight: 0,
    paddingTop: 0,
    paddingBottom: 0,
    itemSpacing: 0,
    opacity: 1,
    minWidth: null,
    topLeftRadius: 0,
    topRightRadius: 0,
    bottomRightRadius: 0,
    bottomLeftRadius: 0,
    cornerRadius: 0,
    boundVariables,
  };
  const node = new Proxy(fields, {
    set(target, key: string, value) {
      writes.push(key);
      target[key] = typeof value === 'number' ? Math.fround(value) : value;
      delete boundVariables[key];
      return true;
    },
  });
  fields.resize = (width: number, height: number) => {
    writes.push('resize');
    Object.assign(fields, { width, height });
    delete boundVariables.width;
    delete boundVariables.height;
  };
  fields.setBoundVariable = (field: string, variable: any) => {
    writes.push(`bind ${field}`);
    boundVariables[field] = { type: 'VARIABLE_ALIAS', id: variable.id };
    fields[field] = field === 'opacity' ? variable.value / 100 : variable.value;
  };
  return { node: node as unknown as FrameNode, writes };
}

function useVariables(resolved: Record<string, number>) {
  (figma.variables as any).importVariableByKeyAsync = jest.fn(async (key: string) => ({
    id: key, value: resolved[key], resolveForConsumer: () => ({ value: resolved[key] }),
  }));
  defaultTokenValueRetriever.initiate({
    tokens: [],
    variableReferences: new Map(Object.keys(resolved).map((key) => [key, key])),
    applyVariablesStylesOrRawValue: ApplyVariablesStylesOrRawValues.VARIABLES_STYLES,
  });
}

const apply = (node: BaseNode, next = values) => setValuesOnNode({ node, values: { ...next }, data });

describe('applying number tokens again', () => {
  beforeEach(() => useVariables({}));

  it('does not write raw values that are already set', async () => {
    const { node, writes } = createNode();
    await apply(node);
    expect(writes).toHaveLength(9);

    writes.length = 0;
    await apply(node);
    expect(writes).toEqual([]);

    await apply(node, { ...values, itemSpacing: '5', borderRadius: '6' });
    expect(writes).toEqual(['cornerRadius', 'itemSpacing']);
  });

  it('does not bind variables that are already bound', async () => {
    const { node, writes } = createNode();
    const resolved = {
      sizing: 40, spacing: 8, borderRadius: 6, itemSpacing: 4, opacity: 50, minWidth: 10,
    };
    useVariables(resolved);
    await apply(node);
    expect(writes).toHaveLength(13);

    writes.length = 0;
    await apply(node);
    expect(writes).toEqual([]);
  });

  it('removes a variable even if the raw value is the same', async () => {
    const { node, writes } = createNode();
    useVariables({ itemSpacing: 4, sizing: 40, borderRadius: 13.3 });
    await apply(node);
    useVariables({});
    writes.length = 0;
    await apply(node);

    expect(writes).toEqual(expect.arrayContaining(['itemSpacing', 'resize']));
    expect(node.boundVariables?.itemSpacing).toBeUndefined();
    expect(node.boundVariables?.width).toBeUndefined();
  });

  it.each(['HUG', 'FILL'])('still writes the size of a layer set to %s', async (layoutSizing) => {
    const { node, writes } = createNode(layoutSizing);
    await apply(node);
    await apply(node);
    expect(writes.filter((write) => write === 'resize')).toHaveLength(2);

    useVariables({ sizing: 40 });
    await apply(node);
    await apply(node);
    expect(writes.filter((write) => write === 'bind width')).toHaveLength(2);
  });
});
