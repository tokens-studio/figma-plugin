import { TokenChangeLogProperty } from '@/figmaStorage/TokenChangeLogProperty';
import type {
  TokenChangeAuthor, TokenChangeLog, TokenChangesSinceSeen, TokenEditor, TokenFingerprints,
} from '@/types/TokenChangeLog';
import { diffFingerprints, mergeTokenChanges } from '@/utils/tokenFingerprint';

export const MAX_ENTRIES = 50;
export const MAX_CHANGES_PER_ENTRY = 200;
// Saves by the same person within this time become one entry.
export const MERGE_WINDOW_MS = 30 * 60 * 1000;
export const EDITOR_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export function currentAuthor(): TokenChangeAuthor | null {
  const user = figma.currentUser;
  if (!user?.id) return null;
  return { id: user.id, name: user.name };
}

function emptyLog(fingerprints: TokenFingerprints): TokenChangeLog {
  return {
    version: 1, fingerprints, entries: [], seen: {},
  };
}

/**
 * Adds what changed since the last save to the log, under the name of the person who saved.
 * The first save in a file only stores the fingerprints: there is nothing to compare with yet.
 */
export function appendTokenChanges(
  log: TokenChangeLog | null,
  fingerprints: TokenFingerprints,
  author: TokenChangeAuthor | null,
  now = Date.now(),
): TokenChangeLog {
  if (!log) {
    const fresh = emptyLog(fingerprints);
    if (author) fresh.seen[author.id] = now;
    return fresh;
  }
  const changes = diffFingerprints(log.fingerprints, fingerprints);
  const next: TokenChangeLog = { ...log, fingerprints };
  if (changes.length === 0 || !author) return next;

  const entries = [...log.entries];
  const last = entries[entries.length - 1];
  if (last && last.by.id === author.id && now - last.at < MERGE_WINDOW_MS) {
    const merged = mergeTokenChanges(last.changes, changes);
    entries[entries.length - 1] = {
      by: author,
      at: now,
      changes: merged.slice(0, MAX_CHANGES_PER_ENTRY),
      total: Math.max(merged.length, last.total - last.changes.length + merged.length),
    };
    if (merged.length === 0) entries.pop();
  } else {
    entries.push({
      by: author, at: now, changes: changes.slice(0, MAX_CHANGES_PER_ENTRY), total: changes.length,
    });
  }
  // The person who saved has seen their own changes.
  next.seen = { ...log.seen, [author.id]: now };
  next.entries = entries.slice(-MAX_ENTRIES);
  return next;
}

export function changesSinceSeen(log: TokenChangeLog | null, me: TokenChangeAuthor | null, now = Date.now()): TokenChangesSinceSeen {
  if (!log || !me) return { me, entries: [], editors: me ? [me] : [] };
  const seenAt = log.seen[me.id];
  // A person who never opened the log starts from now, not from the whole history.
  const entries = seenAt === undefined
    ? []
    : log.entries.filter((entry) => entry.at > seenAt && entry.by.id !== me.id);
  const editors = new Map<string, TokenEditor>([[me.id, { ...me }]]);
  log.entries.forEach((entry) => {
    if (now - entry.at >= EDITOR_WINDOW_MS) return;
    const editor = editors.get(entry.by.id) ?? { ...entry.by };
    editor.total = (editor.total ?? 0) + entry.total;
    editor.lastAt = Math.max(editor.lastAt ?? 0, entry.at);
    editors.set(entry.by.id, editor);
  });
  const sorted = Array.from(editors.values()).sort((a, b) => (b.lastAt ?? 0) - (a.lastAt ?? 0));
  return { me, entries, editors: sorted };
}

export async function recordTokenChanges(fingerprints: TokenFingerprints) {
  const log = await TokenChangeLogProperty.read();
  await TokenChangeLogProperty.write(appendTokenChanges(log, fingerprints, currentAuthor()));
}

export async function readChangesSinceSeen(): Promise<TokenChangesSinceSeen> {
  const me = currentAuthor();
  const log = await TokenChangeLogProperty.read();
  const result = changesSinceSeen(log, me);
  // Start the clock for a person who opens the file for the first time.
  if (log && me && log.seen[me.id] === undefined) {
    await TokenChangeLogProperty.write({ ...log, seen: { ...log.seen, [me.id]: Date.now() } });
  }
  return result;
}

export async function markTokenChangesSeen() {
  const me = currentAuthor();
  const log = await TokenChangeLogProperty.read();
  if (!log || !me) return;
  await TokenChangeLogProperty.write({ ...log, seen: { ...log.seen, [me.id]: Date.now() } });
}
