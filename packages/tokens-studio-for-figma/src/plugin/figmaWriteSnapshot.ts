/* eslint-disable no-continue -- Undo walks several maps and skips entries that need no work. */
import type {
  FigmaWriteItem, FigmaWriteReceipt, FigmaWriteUndoResult,
} from '@/types/FigmaWriteReceipt';
import { getVariablesWithoutZombies } from './getVariablesWithoutZombies';

/**
 * Snapshots of the file's variables and styles, taken before a write to Figma.
 * The receipt compares the snapshot with the file after the write, and Undo puts the snapshot back.
 * The plugin keeps one snapshot: the one of the last write.
 */

type VariableSnapshot = {
  id: string;
  name: string;
  collectionId: string;
  resolvedType: VariableResolvedDataType;
  valuesByMode: Record<string, VariableValue>;
  description: string;
  scopes: VariableScope[];
  codeSyntax: Record<string, string>;
  hiddenFromPublishing: boolean;
};

type CollectionSnapshot = {
  id: string;
  name: string;
  modes: { modeId: string; name: string }[];
  // Overrides of an extended collection, serialised. Undo cannot clear them one by one.
  overrides: string | null;
};

type TextStyleProps = {
  fontName: FontName;
  fontSize: number;
  lineHeight: LineHeight;
  letterSpacing: LetterSpacing;
  paragraphSpacing: number;
  paragraphIndent: number;
  textCase: TextCase;
  textDecoration: TextDecoration;
};

type StyleSnapshot =
  | { kind: 'paintStyle'; id: string; name: string; description: string; paints: Paint[] }
  | { kind: 'effectStyle'; id: string; name: string; description: string; effects: Effect[] }
  | {
    kind: 'textStyle'; id: string; name: string; description: string; props: TextStyleProps; boundVariables: Record<string, string>
  };

export type FigmaSnapshot = {
  id: string;
  takenAt: number;
  variables: Map<string, VariableSnapshot>;
  collections: Map<string, CollectionSnapshot>;
  styles: Map<string, StyleSnapshot>;
};

type FileState = Omit<FigmaSnapshot, 'id' | 'takenAt'>;

let lastSnapshot: FigmaSnapshot | null = null;
// The file right after the write. What differs from it at Undo was changed by hand, and Undo keeps it.
let lastResult: FileState | null = null;
let snapshotCounter = 0;

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

function snapshotVariable(variable: Variable): VariableSnapshot {
  return {
    id: variable.id,
    name: variable.name,
    collectionId: variable.variableCollectionId,
    resolvedType: variable.resolvedType,
    valuesByMode: clone(variable.valuesByMode),
    description: variable.description ?? '',
    scopes: [...(variable.scopes ?? [])],
    codeSyntax: { ...(variable.codeSyntax ?? {}) },
    hiddenFromPublishing: Boolean(variable.hiddenFromPublishing),
  };
}

function snapshotCollection(collection: VariableCollection): CollectionSnapshot {
  const overrides = (collection as VariableCollection & { variableOverrides?: unknown }).variableOverrides;
  return {
    id: collection.id,
    name: collection.name,
    modes: collection.modes.map((m) => ({ modeId: m.modeId, name: m.name })),
    overrides: overrides ? JSON.stringify(overrides) : null,
  };
}

function boundVariableIds(style: TextStyle): Record<string, string> {
  const result: Record<string, string> = {};
  Object.entries(style.boundVariables ?? {}).forEach(([field, alias]) => {
    if (alias && typeof alias === 'object' && 'id' in alias) result[field] = (alias as VariableAlias).id;
  });
  return result;
}

async function readFile(): Promise<Omit<FigmaSnapshot, 'id' | 'takenAt'>> {
  const [variables, collections, paintStyles, textStyles, effectStyles] = await Promise.all([
    getVariablesWithoutZombies(),
    figma.variables.getLocalVariableCollectionsAsync(),
    figma.getLocalPaintStylesAsync(),
    figma.getLocalTextStylesAsync(),
    figma.getLocalEffectStylesAsync(),
  ]);

  const styles = new Map<string, StyleSnapshot>();
  paintStyles.forEach((s) => styles.set(s.id, {
    kind: 'paintStyle', id: s.id, name: s.name, description: s.description, paints: clone(s.paints) as Paint[],
  }));
  effectStyles.forEach((s) => styles.set(s.id, {
    kind: 'effectStyle', id: s.id, name: s.name, description: s.description, effects: clone(s.effects) as Effect[],
  }));
  textStyles.forEach((s) => styles.set(s.id, {
    kind: 'textStyle',
    id: s.id,
    name: s.name,
    description: s.description,
    props: clone({
      fontName: s.fontName,
      fontSize: s.fontSize,
      lineHeight: s.lineHeight,
      letterSpacing: s.letterSpacing,
      paragraphSpacing: s.paragraphSpacing,
      paragraphIndent: s.paragraphIndent,
      textCase: s.textCase,
      textDecoration: s.textDecoration,
    }),
    boundVariables: boundVariableIds(s),
  }));

  return {
    variables: new Map(variables.map((v) => [v.id, snapshotVariable(v)])),
    collections: new Map(collections.map((c) => [c.id, snapshotCollection(c)])),
    styles,
  };
}

export async function takeFigmaSnapshot(): Promise<string> {
  snapshotCounter += 1;
  lastResult = null;
  const id = `${Date.now()}-${snapshotCounter}`;
  lastSnapshot = { id, takenAt: Date.now(), ...(await readFile()) };
  return id;
}

export function getFigmaSnapshot(id: string): FigmaSnapshot | null {
  return lastSnapshot?.id === id ? lastSnapshot : null;
}

export function clearFigmaSnapshot() {
  lastSnapshot = null;
  lastResult = null;
}

function variableComparable(v: VariableSnapshot) {
  return JSON.stringify([v.name, v.valuesByMode, v.description, v.scopes, v.codeSyntax, v.hiddenFromPublishing]);
}

function styleComparable(s: StyleSnapshot) {
  if (s.kind === 'paintStyle') return JSON.stringify([s.name, s.description, s.paints]);
  if (s.kind === 'effectStyle') return JSON.stringify([s.name, s.description, s.effects]);
  return JSON.stringify([s.name, s.description, s.props, s.boundVariables]);
}

export function diffSnapshots(before: FigmaSnapshot, after: Omit<FigmaSnapshot, 'id' | 'takenAt'>): FigmaWriteReceipt {
  const created: FigmaWriteItem[] = [];
  const updated: FigmaWriteItem[] = [];
  const removed: FigmaWriteItem[] = [];
  const collectionName = (id: string) => after.collections.get(id)?.name ?? before.collections.get(id)?.name ?? '';

  after.variables.forEach((v, id) => {
    const old = before.variables.get(id);
    const item: FigmaWriteItem = { kind: 'variable', name: v.name, collection: collectionName(v.collectionId) };
    if (!old) created.push(item);
    else if (variableComparable(old) !== variableComparable(v)) updated.push(item);
  });
  before.variables.forEach((v, id) => {
    if (!after.variables.has(id)) removed.push({ kind: 'variable', name: v.name, collection: collectionName(v.collectionId) });
  });

  after.styles.forEach((s, id) => {
    const old = before.styles.get(id);
    const item: FigmaWriteItem = { kind: s.kind, name: s.name };
    if (!old) created.push(item);
    else if (styleComparable(old) !== styleComparable(s)) updated.push(item);
  });
  before.styles.forEach((s, id) => {
    if (!after.styles.has(id)) removed.push({ kind: s.kind, name: s.name });
  });

  const collectionsCreated: string[] = [];
  const modesCreated: string[] = [];
  let overridesChanged = false;
  after.collections.forEach((c, id) => {
    const old = before.collections.get(id);
    if (!old) {
      collectionsCreated.push(c.name);
      return;
    }
    const oldModeIds = new Set(old.modes.map((m) => m.modeId));
    c.modes.forEach((m) => {
      if (!oldModeIds.has(m.modeId)) modesCreated.push(`${c.name} / ${m.name}`);
    });
    if (old.overrides !== c.overrides) overridesChanged = true;
  });

  return {
    snapshotId: before.id,
    finishedAt: Date.now(),
    created,
    updated,
    removed,
    collectionsCreated,
    modesCreated,
    canUndo: !overridesChanged,
    undoBlockedReason: overridesChanged ? 'The export changed overrides in an extended collection. Figma cannot clear those one by one.' : undefined,
  };
}

export async function getFigmaWriteReceipt(snapshotId: string): Promise<FigmaWriteReceipt | null> {
  const before = getFigmaSnapshot(snapshotId);
  if (!before) return null;
  lastResult = await readFile();
  return diffSnapshots(before, lastResult);
}

function mapAliases(value: VariableValue, idMap: Map<string, string>): VariableValue {
  if (value && typeof value === 'object' && 'type' in value && (value as VariableAlias).type === 'VARIABLE_ALIAS') {
    const alias = value as VariableAlias;
    const mapped = idMap.get(alias.id);
    return mapped ? { type: 'VARIABLE_ALIAS', id: mapped } : alias;
  }
  return value;
}

async function restoreVariable(variable: Variable, snap: VariableSnapshot, idMap: Map<string, string>, collection: VariableCollection | null) {
  if (variable.name !== snap.name) variable.name = snap.name;
  if ((variable.description ?? '') !== snap.description) variable.description = snap.description;
  if (JSON.stringify(variable.scopes) !== JSON.stringify(snap.scopes)) variable.scopes = snap.scopes;
  if (Boolean(variable.hiddenFromPublishing) !== snap.hiddenFromPublishing) variable.hiddenFromPublishing = snap.hiddenFromPublishing;
  const currentSyntax = variable.codeSyntax ?? {};
  Object.keys(currentSyntax).forEach((platform) => {
    if (!(platform in snap.codeSyntax)) variable.removeVariableCodeSyntax(platform as CodeSyntaxPlatform);
  });
  Object.entries(snap.codeSyntax).forEach(([platform, value]) => {
    if ((currentSyntax as Record<string, string>)[platform] !== value) variable.setVariableCodeSyntax(platform as CodeSyntaxPlatform, value);
  });
  const modeIds = new Set(collection?.modes.map((m) => m.modeId) ?? []);
  Object.entries(snap.valuesByMode).forEach(([modeId, value]) => {
    if (collection && !modeIds.has(modeId)) return;
    const target = mapAliases(value, idMap);
    if (JSON.stringify(variable.valuesByMode[modeId]) !== JSON.stringify(target)) {
      variable.setValueForMode(modeId, target);
    }
  });
}

async function restoreStyle(style: BaseStyle, snap: StyleSnapshot, idMap: Map<string, string>) {
  if (style.name !== snap.name) style.name = snap.name;
  if (style.description !== snap.description) style.description = snap.description;
  if (snap.kind === 'paintStyle') {
    (style as PaintStyle).paints = clone(snap.paints).map((paint) => {
      const bound = (paint as SolidPaint).boundVariables?.color;
      if (bound && idMap.has(bound.id)) {
        return { ...paint, boundVariables: { color: { type: 'VARIABLE_ALIAS', id: idMap.get(bound.id)! } } } as Paint;
      }
      return paint;
    });
  } else if (snap.kind === 'effectStyle') {
    (style as EffectStyle).effects = clone(snap.effects);
  } else {
    const text = style as TextStyle;
    await figma.loadFontAsync(snap.props.fontName);
    text.fontName = snap.props.fontName;
    text.fontSize = snap.props.fontSize;
    text.lineHeight = snap.props.lineHeight;
    text.letterSpacing = snap.props.letterSpacing;
    text.paragraphSpacing = snap.props.paragraphSpacing;
    text.paragraphIndent = snap.props.paragraphIndent;
    text.textCase = snap.props.textCase;
    text.textDecoration = snap.props.textDecoration;
    const fields = new Set([...Object.keys(boundVariableIds(text)), ...Object.keys(snap.boundVariables)]);
    for (const field of fields) {
      const id = snap.boundVariables[field];
      const variable = id ? await figma.variables.getVariableByIdAsync(idMap.get(id) ?? id) : null;
      text.setBoundVariable(field as VariableBindableTextField, variable);
    }
  }
}

/**
 * Puts the variables and styles back as they were in the snapshot.
 * Variables and styles the write removed come back with their old names and values, but with new ids,
 * so layers that were bound to them stay unbound.
 */
export async function undoFigmaWrite(snapshotId: string): Promise<FigmaWriteUndoResult | null> {
  const before = getFigmaSnapshot(snapshotId);
  if (!before) return null;
  const now = await readFile();
  const result: FigmaWriteUndoResult = {
    restored: 0, recreated: 0, removed: 0, failed: [], kept: [],
  };
  // Without a receipt there is no record of the file after the write, so everything counts as written by it.
  const after = lastResult ?? now;
  const variableTouched = (id: string) => {
    const [a, b] = [after.variables.get(id), now.variables.get(id)];
    return a && b ? variableComparable(a) !== variableComparable(b) : a !== b;
  };
  const styleTouched = (id: string) => {
    const [a, b] = [after.styles.get(id), now.styles.get(id)];
    return a && b ? styleComparable(a) !== styleComparable(b) : a !== b;
  };
  const idMap = new Map<string, string>();

  // 1. Collections the write created go away with their variables.
  for (const [id, snap] of now.collections) {
    if (!before.collections.has(id) && after.collections.has(id)) {
      const ownVariables = Array.from(now.variables.entries()).filter(([, v]) => v.collectionId === id);
      if (ownVariables.some(([variableId]) => variableTouched(variableId))) {
        result.kept.push(snap.name);
        continue;
      }
      const collection = await figma.variables.getVariableCollectionByIdAsync(id);
      if (collection) {
        result.removed += ownVariables.length;
        collection.remove();
      }
    }
  }

  // 2. Modes the write added to existing collections, and names of collections and modes.
  for (const [id, snap] of before.collections) {
    const collection = await figma.variables.getVariableCollectionByIdAsync(id);
    if (!collection) continue;
    const oldModes = new Map(snap.modes.map((m) => [m.modeId, m.name]));
    const writtenModes = new Map(after.collections.get(id)?.modes.map((m) => [m.modeId, m.name]));
    collection.modes.forEach((m) => {
      // Added or renamed by hand since.
      if (writtenModes.get(m.modeId) !== m.name) return;
      if (!oldModes.has(m.modeId)) {
        try { collection.removeMode(m.modeId); } catch (e) { result.failed.push(`${collection.name} / ${m.name}`); }
      } else if (oldModes.get(m.modeId) !== m.name) {
        collection.renameMode(m.modeId, oldModes.get(m.modeId)!);
      }
    });
    if (collection.name !== snap.name && collection.name === after.collections.get(id)?.name) collection.name = snap.name;
  }

  // 3. Variables the write created in existing collections.
  for (const [id, snap] of now.variables) {
    if (!before.variables.has(id) && before.collections.has(snap.collectionId) && after.variables.has(id)) {
      if (variableTouched(id)) {
        result.kept.push(snap.name);
        continue;
      }
      const variable = await figma.variables.getVariableByIdAsync(id);
      if (variable) {
        variable.remove();
        result.removed += 1;
      }
    }
  }

  // 4. Variables the write removed come back first, so aliases can point at them.
  const recreated: [Variable, VariableSnapshot][] = [];
  for (const [id, snap] of before.variables) {
    // Still there, or deleted by hand since.
    if (now.variables.has(id) || after.variables.has(id)) continue;
    const collection = await figma.variables.getVariableCollectionByIdAsync(snap.collectionId);
    if (!collection) {
      result.failed.push(snap.name);
      continue;
    }
    try {
      const variable = figma.variables.createVariable(snap.name, collection, snap.resolvedType);
      idMap.set(id, variable.id);
      recreated.push([variable, snap]);
      result.recreated += 1;
    } catch (e) {
      result.failed.push(snap.name);
    }
  }

  // 5. Values, names and settings of every variable that changed.
  for (const [id, snap] of before.variables) {
    const current = now.variables.get(id);
    if (current && variableComparable(current) === variableComparable(snap)) continue;
    if (current && variableTouched(id)) {
      result.kept.push(current.name);
      continue;
    }
    const variable = current
      ? await figma.variables.getVariableByIdAsync(id)
      : recreated.find(([, s]) => s.id === id)?.[0] ?? null;
    if (!variable) continue;
    try {
      const collection = await figma.variables.getVariableCollectionByIdAsync(snap.collectionId);
      await restoreVariable(variable, snap, idMap, collection);
      if (current) result.restored += 1;
    } catch (e) {
      result.failed.push(snap.name);
    }
  }

  // 6. Styles: remove the new ones, bring back the removed ones, restore the changed ones.
  for (const [id, snap] of now.styles) {
    if (!before.styles.has(id) && after.styles.has(id)) {
      if (styleTouched(id)) {
        result.kept.push(snap.name);
        continue;
      }
      const style = await figma.getStyleByIdAsync(id);
      if (style) {
        style.remove();
        result.removed += 1;
      }
    }
  }
  for (const [id, snap] of before.styles) {
    const current = now.styles.get(id);
    if (current && styleComparable(current) === styleComparable(snap)) continue;
    if (styleTouched(id)) {
      if (current) result.kept.push(current.name);
      continue;
    }
    try {
      let style: BaseStyle | null = current ? await figma.getStyleByIdAsync(id) : null;
      if (!style) {
        if (snap.kind === 'paintStyle') style = figma.createPaintStyle();
        else if (snap.kind === 'effectStyle') style = figma.createEffectStyle();
        else style = figma.createTextStyle();
        result.recreated += 1;
      } else {
        result.restored += 1;
      }
      await restoreStyle(style, snap, idMap);
    } catch (e) {
      result.failed.push(snap.name);
    }
  }

  clearFigmaSnapshot();
  return result;
}
