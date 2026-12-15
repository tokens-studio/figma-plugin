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

// Nothing about a person stays in the file longer than this: not their changes, and not when they last looked.
function dropExpired(log: TokenChangeLog, now: number): TokenChangeLog {
  return {
    ...log,
    entries: log.entries.filter((entry) => now - entry.at < EDITOR_WINDOW_MS),
    seen: Object.fromEntries(Object.entries(log.seen).filter(([, at]) => now - at < EDITOR_WINDOW_MS)),
  };
}

export function removePerson(log: TokenChangeLog, id: string): TokenChangeLog {
  const { [id]: removed, ...seen } = log.seen;
  return { ...log, entries: log.entries.filter((entry) => entry.by.id !== id), seen };
}

function emptyLog(fingerprints: TokenFingerprints): TokenChangeLog {
  return {
    version: 1, fingerprints, entries: [], seen: {},
  };
}

/**
 * Adds what changed since the last save to the log, under the name of the person who saved.
 * Without an author the tokens become the new baseline and nobody is named: that is a pull, or an unknown user.
 * The first save in a file only stores the fingerprints: there is nothing to compare with yet.
 */
export function appendTokenChanges(
  stored: TokenChangeLog | null,
  fingerprints: TokenFingerprints,
  author: TokenChangeAuthor | null,
  now = Date.now(),
): TokenChangeLog {
  if (!stored) {
    const fresh = emptyLog(fingerprints);
    if (author) fresh.seen[author.id] = now;
    return fresh;
  }
  const log = dropExpired(stored, now);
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

// Every change reads the log and writes it back, so they run one after the other. Two quick saves would
// otherwise start from the same log, and the second would erase the first.
let queue: Promise<unknown> = Promise.resolve();
function update(change: (log: TokenChangeLog | null) => TokenChangeLog | null): Promise<void> {
  const next = queue.then(async () => {
    const log = await TokenChangeLogProperty.read();
    const changed = change(log);
    if (changed && changed !== log) await TokenChangeLogProperty.write(changed);
  });
  queue = next.catch(() => {});
  return next;
}

export function recordTokenChanges(fingerprints: TokenFingerprints, isEdit: boolean) {
  return update((log) => appendTokenChanges(log, fingerprints, isEdit ? currentAuthor() : null));
}

export function markTokenChangesSeen() {
  const me = currentAuthor();
  return update((log) => (log && me ? { ...log, seen: { ...log.seen, [me.id]: Date.now() } } : log));
}

export async function readChangesSinceSeen(): Promise<TokenChangesSinceSeen> {
  const me = currentAuthor();
  // Also here, so old entries go away in a file that people open but no longer edit.
  await update((stored) => {
    if (!stored) return stored;
    const kept = dropExpired(stored, Date.now());
    const same = kept.entries.length === stored.entries.length && Object.keys(kept.seen).length === Object.keys(stored.seen).length;
    return same ? stored : kept;
  });
  const log = await TokenChangeLogProperty.read();
  // Start the clock for a person who opens the file for the first time.
  if (log && me && log.seen[me.id] === undefined) await markTokenChangesSeen();
  return changesSinceSeen(log, me);
}

// Takes the current user's name, changes and visits out of the file.
export function forgetMe() {
  const me = currentAuthor();
  return update((log) => (log && me ? removePerson(log, me.id) : log));
}
