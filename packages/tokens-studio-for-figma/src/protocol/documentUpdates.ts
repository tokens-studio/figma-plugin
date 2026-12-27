import {
  AsyncMessageTypes, UpdateAsyncMessage, UpdatePatch, UpdateResult,
} from '@/types/AsyncMessages';
import type { AnyTokenList, SingleToken } from '@/types/tokens';
import { isEqual } from '@/utils/isEqual';
import { encodeDocumentPart } from '@/figmaStorage/documentCodec';

type Replacements = [number, SingleToken][];

function changedRows(before: AnyTokenList, after: AnyTokenList) {
  const changes: Replacements = [];
  if (before !== after) {
    after.forEach((row, i) => {
      if (!isEqual(row, before[i])) changes.push([i, row]);
    });
  }
  return changes;
}

function replaceRows(rows: AnyTokenList, changes: Replacements) {
  if (!changes.length) return rows;
  const next = rows.slice();
  for (const [index, row] of changes) {
    if (!Number.isInteger(index) || index < 0 || index >= rows.length) throw new Error('Invalid update index');
    next[index] = row;
  }
  return next;
}

// Keep structural edits and changes of destination on the original full-message path.
export function makePatch(base: UpdateAsyncMessage, next: UpdateAsyncMessage, baseId: string): UpdatePatch | undefined {
  const {
    tokenValues, tokens, themes, compressedTokens, compressedThemes, type, ...settings
  } = next;
  const keys = Object.keys(tokenValues);
  if (next.storageProvider !== base.storageProvider || !isEqual(keys, Object.keys(base.tokenValues))
    || keys.some((key) => tokenValues[key].length !== base.tokenValues[key].length)
    || (tokens && tokens.length !== base.tokens?.length)) return undefined;
  const sets = keys.map((set) => [set, changedRows(base.tokenValues[set], tokenValues[set])] as const);
  return {
    ...settings,
    type: AsyncMessageTypes.UPDATE_PATCH,
    baseId,
    rows: Object.fromEntries(sets.filter(([, changes]) => changes.length)),
    resolved: tokens && changedRows(base.tokens!, tokens),
    ...(!isEqual(themes, base.themes) && { themes }),
  };
}

function expandPatch(base: UpdateAsyncMessage, patch: UpdatePatch): UpdateAsyncMessage {
  const {
    type, baseId, rows, resolved, themes, ...settings
  } = patch;
  const tokenValues = { ...base.tokenValues };
  for (const [set, changes] of Object.entries(rows)) {
    if (!Array.isArray(tokenValues[set])) throw new Error('Unknown update set');
    tokenValues[set] = replaceRows(tokenValues[set], changes);
  }
  return {
    ...settings,
    type: AsyncMessageTypes.UPDATE,
    tokenValues,
    tokens: resolved && replaceRows(base.tokens!, resolved),
    themes: themes ?? base.themes,
    compressedTokens: Object.keys(rows).length ? encodeDocumentPart(tokenValues) : base.compressedTokens,
    compressedThemes: themes ? encodeDocumentPart(themes) : base.compressedThemes,
  };
}

type Update = UpdateAsyncMessage | UpdatePatch;
type Transport = (message: Update) => Promise<UpdateResult>;

// A lost acknowledgement must never replay a write. Only an explicit base mismatch,
// returned before any side effects, permits sending the full message again.
export function documentSender(send: Transport) {
  let accepted: { id: string; snapshot: UpdateAsyncMessage } | undefined;
  let queue = Promise.resolve();
  return (message: UpdateAsyncMessage) => {
    const task = queue.then(async () => {
      const patch = accepted && makePatch(accepted.snapshot, message, accepted.id);
      accepted = undefined;
      let result = await send(patch ?? message);
      if (patch && result.needsFull) result = await send(message);
      if (result.acceptedId) accepted = { id: result.acceptedId, snapshot: message };
      return result;
    });
    queue = task.then(() => undefined, () => undefined);
    return task;
  };
}

function affectedNames(base: UpdateAsyncMessage, patch: UpdatePatch) {
  if (!patch.resolved || !patch.affectedNames || patch.themes || !base.tokens
    || !isEqual(base.settings, patch.settings) || !isEqual(base.activeTheme, patch.activeTheme)
    || !isEqual(base.usedTokenSet, patch.usedTokenSet) || patch.settings.shouldUpdateStyles
    || patch.settings.shouldSwapStyles || patch.settings.shouldSwapFigmaModes) return undefined;
  const names = new Set(patch.affectedNames);
  for (const [index, row] of patch.resolved) {
    names.add(base.tokens[index].name);
    names.add(row.name);
  }
  return names;
}

export function documentReceiver(apply: (message: UpdateAsyncMessage, affected?: Set<string>) => Promise<{ nodes: number }>) {
  let accepted: { id: string; snapshot: UpdateAsyncMessage } | undefined;
  let sequence = 0;
  let queue = Promise.resolve();
  return (message: Update): Promise<UpdateResult> => {
    const task = queue.then(async () => {
      let snapshot: UpdateAsyncMessage;
      let affected: Set<string> | undefined;
      if (message.type === AsyncMessageTypes.UPDATE_PATCH) {
        if (!accepted || accepted.id !== message.baseId) return { nodes: 0, needsFull: true };
        snapshot = expandPatch(accepted.snapshot, message);
        affected = affectedNames(accepted.snapshot, message);
      } else {
        snapshot = message;
      }
      accepted = undefined;
      const result = await apply(snapshot, affected);
      sequence += 1;
      const id = `${Date.now()}-${sequence}`;
      accepted = { id, snapshot };
      return { ...result, acceptedId: id };
    });
    queue = task.then(() => undefined, () => undefined);
    return task;
  };
}
