import { notifyToUI } from '@/plugin/notifiers';
import { RestApiError } from '@/utils/tokensStudio/restApi';
import { RestTimeoutError } from '@/utils/tokensStudio/RestTimeoutError';
import { describeSimpleViewRefusal } from '@/utils/tokensStudio/simpleView';
import { studioText } from '@/utils/tokensStudio/studioText';
import { RefreshError } from '@/app/services/RefreshError';
import { describeStudioSyncError, isStudioUnauthorized, StudioSignInRequiredError } from './studioSyncErrors';

/**
 * Writes to Tokens Studio. Each one shows in the plugin at once and is sent in the background, one at a time
 * and in the order they were made, as Studio applies them to a branch. When Studio refuses one, the plugin
 * takes it back out and tells the user what failed.
 *
 * Something created locally (a mode, a token) has no Studio id until Studio answers. It goes by a placeholder
 * until then: a later write resolves the placeholder when it is sent, and fails without being sent when the
 * write that created it was refused.
 */

/** A part of the plugin's state that mirrors Studio, rebuilt from what Studio has plus the writes on their way. */
export type StudioSlice<T> = {
  key: string;
  read?: () => T;
  write: (value: T) => void;
};

export type StudioRebase<T> = {
  slice: StudioSlice<T>;
  /** The write's change to the slice. It runs again whenever the slice is rebuilt, so it must be pure. */
  change: (value: T) => T;
  /** What Studio has, when the slice already shows this write (the reducer applied it). Defaults to `slice.read()`. */
  base?: T;
};

export type StudioWrite<R = any> = {
  /** What the user is told when Studio refuses the write, followed by the reason: `Couldn't add mode "Sepia"`. */
  failure: string;
  /** Shows the change in the plugin. Runs at once. */
  apply?: () => void;
  /** Takes back what `apply` (or the reducer before it) did. */
  revert?: () => void;
  /** A change to a slice the plugin rebuilds from Studio's state: undone by leaving it out of the rebuild. */
  rebase?: StudioRebase<any>;
  /**
   * Sends the write. Throws when Studio refuses it; resolves null when nothing was sent and there is nothing to tell
   * the user: they were already told why, or there was nothing to send.
   */
  send: () => Promise<R | null | undefined>;
  /**
   * Returns the Studio id of each placeholder the write created. Runs whatever the plugin shows, since later writes
   * of the same project need the ids: it must not change the plugin's state.
   */
  confirm?: (result: R) => Record<string, string> | void;
  /** Records what Studio assigned in the plugin's state. Skipped once the plugin shows another project or branch. */
  record?: (result: R) => void;
  /** Placeholders this write creates. */
  creates?: string[];
  /** False once the plugin shows another project or branch, whose state the write never changed. */
  stillCurrent?: () => boolean;
  /** Pull the project from Studio once every write is through: Studio changed more than the write says. */
  pullWhenIdle?: boolean;
  /** Pull the project once every write is through when Studio refuses this one: the plugin keeps no copy of what it replaced. */
  pullOnRefusal?: boolean;
};

/**
 * Why a placeholder has no Studio id: Studio refused the write creating it, didn't answer it in time, or saved it
 * without returning the id.
 */
export type MissingIdReason = 'refused' | 'unconfirmed' | 'missing';

const DEPENDENCY_MESSAGES: Record<MissingIdReason, string> = {
  refused: 'it needed an earlier change that wasn\'t saved.',
  unconfirmed: 'it needed an earlier change that Tokens Studio didn\'t confirm in time. The project was reloaded: try again.',
  missing: 'Tokens Studio saved an earlier change without returning its id. The project was reloaded: try again.',
};

/** A write needed something an earlier write was to create in Studio, and there is no Studio id for it. */
export class DependencyFailedError extends Error {
  reason: MissingIdReason;

  constructor(reason: MissingIdReason = 'refused') {
    super(DEPENDENCY_MESSAGES[reason]);
    this.name = 'DependencyFailedError';
    this.reason = reason;
  }
}

/**
 * Runs `read`; undefined when it needs something Studio refused to create, so there is nothing to write. Throws when
 * the id is missing for another reason, so the write is reported.
 */
export function unlessRefused<T>(read: () => T): { value: T } | undefined {
  try {
    return { value: read() };
  } catch (error) {
    if (error instanceof DependencyFailedError && error.reason === 'refused') return undefined;
    throw error;
  }
}

/** Why Studio refused a write, in the words the user sees. */
export function describeStudioWriteError(error: unknown): string {
  if (error instanceof DependencyFailedError) return error.message;
  if (error instanceof StudioSignInRequiredError || error instanceof RefreshError || isStudioUnauthorized(error)) {
    return describeStudioSyncError(error).message;
  }
  const refusal = describeSimpleViewRefusal(error);
  if (refusal) return refusal.message;
  if (error instanceof RestApiError && error.detail) return error.detail;
  return error instanceof Error ? error.message : 'Unknown error';
}

type Tracked = { slice: StudioSlice<any>; base: any; pending: StudioWrite[] };

// Placeholder → Studio id; null once it is known to have none, undefined while the write creating it is on its way.
// Studio ids are kept once the writes are through: a dialog opened before Studio answered still holds the placeholder.
const placeholders = new Map<string, string | null | undefined>();
// Why a placeholder has no id. Kept once the writes are through, for the same dialogs: the placeholder must never be
// taken for a Studio id and sent.
const missingIds = new Map<string, MissingIdReason>();
// Studio id → the placeholder it replaced. Kept once the writes are through, for `stableId`.
const replaced = new Map<string, string>();
const tracked = new Map<string, Tracked>();
const trackedBy = new Map<StudioWrite, Tracked>();

let queue: Promise<unknown> = Promise.resolve();
let pendingWrites = 0;
let generation = 0;
let placeholderCount = 0;
let draining = false;
let pullRequested = false;
let pull: (() => Promise<void>) | null = null;
let idle: { promise: Promise<void>; resolve: () => void } | null = null;

const isBusy = () => pendingWrites > 0 || draining;

/** A placeholder id for something created locally that Studio has not assigned an id yet. */
export function newPlaceholder(kind: string): string {
  placeholderCount += 1;
  return `local-${kind}-${placeholderCount}`;
}

/**
 * True for a placeholder that still stands for something in the plugin: until every write is through, and after that
 * only when Studio gave it an id. What Studio refused is gone by then, and the rest came in with the pull.
 */
export function isPlaceholder(key: string): boolean {
  return placeholders.has(key);
}

/**
 * The Studio id for a placeholder, for a write about to be sent. Undefined for anything that is not a
 * placeholder; throws when Studio assigned the placeholder no id.
 */
export function resolvePlaceholder(key: string): string | undefined {
  const reason = missingIds.get(key);
  if (reason) throw new DependencyFailedError(reason);
  return placeholders.get(key) ?? undefined;
}

/** The id to send to Studio: a placeholder's Studio id, or the id itself. */
export function studioId(id: string): string {
  return resolvePlaceholder(id) ?? id;
}

/**
 * An id that stays the same when Studio assigns one: the placeholder for something created in the plugin, before and
 * after Studio answered, and the id itself for anything else. For telling apart what the plugin shows, such as an
 * open form or a list key, which must not change while the user works on it.
 */
export function stableId(id: string): string {
  return replaced.get(id) ?? id;
}

/** The id the plugin shows for something: its Studio id once Studio assigned one, else its placeholder. */
export function localId(id: string): string {
  return placeholders.get(id) ?? id;
}

export function hasPendingStudioWrites(): boolean {
  return pendingWrites > 0;
}

/** Counts writes made; a pull compares it to tell whether it may have missed one. */
export function studioWriteGeneration(): number {
  return generation;
}

/** Called by the Tokens Studio provider: pulls the project and replaces the plugin's copy. */
export function setStudioPull(pullProject: (() => Promise<void>) | null): void {
  pull = pullProject;
}

/** Resolves once every write is through and any pull after them is done. */
export function whenStudioWritesIdle(): Promise<void> {
  if (!isBusy()) return Promise.resolve();
  if (!idle) {
    let resolve!: () => void;
    const promise = new Promise<void>((done) => { resolve = done; });
    idle = { promise, resolve };
  }
  return idle.promise;
}

/** Pull the project once every write is through. */
export function requestStudioPull(): Promise<void> {
  pullRequested = true;
  // eslint-disable-next-line @typescript-eslint/no-use-before-define
  if (pendingWrites === 0) drain();
  return whenStudioWritesIdle();
}

/**
 * The plugin replaced its copy of the project (a pull, a switch of project or branch): writes still on their way
 * no longer rebuild the slices they changed, since the new copy is what Studio has.
 */
export function forgetStudioSlices(): void {
  tracked.clear();
  trackedBy.clear();
}

function rebuild(entry: Tracked) {
  entry.slice.write(entry.pending.reduce((value, write) => write.rebase!.change(value), entry.base));
}

function track(write: StudioWrite) {
  if (!write.rebase) return;
  const { slice, base } = write.rebase;
  let entry = tracked.get(slice.key);
  if (!entry) {
    entry = { slice, base: base !== undefined ? base : slice.read?.(), pending: [] };
    tracked.set(slice.key, entry);
  }
  entry.pending.push(write);
  trackedBy.set(write, entry);
  rebuild(entry);
}

function settleSlice(write: StudioWrite, saved: boolean, current: boolean) {
  const entry = trackedBy.get(write);
  trackedBy.delete(write);
  // Not tracked any more: the plugin pulled the project since, and that copy already has whatever Studio kept.
  if (!entry || tracked.get(entry.slice.key) !== entry) return;
  entry.pending = entry.pending.filter((pending) => pending !== write);
  if (saved) entry.base = write.rebase!.change(entry.base);
  if (current) rebuild(entry);
  if (!entry.pending.length || !current) tracked.delete(entry.slice.key);
}

function setMissing(key: string, reason: MissingIdReason) {
  placeholders.set(key, null);
  missingIds.set(key, reason);
}

function refused(write: StudioWrite, error: unknown): false {
  write.creates?.forEach((key) => setMissing(key, 'refused'));
  const current = write.stillCurrent?.() ?? true;
  settleSlice(write, false, current);
  if (current) write.revert?.();
  // Null: nothing was sent, so there is nothing to pull and nothing to tell the user.
  if (error !== null) {
    if (write.pullWhenIdle || write.pullOnRefusal) pullRequested = true;
    notifyToUI(studioText('simpleView.toasts.failedWithReason', { failure: write.failure, reason: describeStudioWriteError(error) }), { error: true });
  }
  return false;
}

/**
 * Studio didn't answer the write in time, so it may have saved it or not. The plugin keeps showing it and pulls the
 * project to find out. A write that needed an id it would have assigned isn't sent.
 */
function unconfirmed(write: StudioWrite, error: unknown): false {
  write.creates?.forEach((key) => setMissing(key, 'unconfirmed'));
  settleSlice(write, true, write.stillCurrent?.() ?? true);
  pullRequested = true;
  notifyToUI(studioText('simpleView.toasts.failedWithReason', { failure: write.failure, reason: describeStudioWriteError(error) }), { error: true });
  return false;
}

async function run(write: StudioWrite): Promise<boolean> {
  let result: any;
  try {
    result = await write.send();
  } catch (error) {
    console.error(`${write.failure}:`, error);
    return error instanceof RestTimeoutError ? unconfirmed(write, error) : refused(write, error);
  }
  if (result === null || result === undefined) return refused(write, null);

  const current = write.stillCurrent?.() ?? true;
  try {
    const ids = write.confirm?.(result);
    if (ids) {
      Object.entries(ids).forEach(([key, id]) => {
        placeholders.set(key, id);
        replaced.set(id, key);
      });
    }
    if (current) write.record?.(result);
  } catch (error) {
    console.error('Failed to record what Tokens Studio saved:', error);
  }
  // A placeholder Studio gave no id for can't be resolved by a later write. Studio saved what it stands for, so the
  // pull after the writes brings its id in.
  write.creates?.forEach((key) => {
    if (placeholders.get(key)) return;
    setMissing(key, 'missing');
    pullRequested = true;
  });
  settleSlice(write, true, current);
  if (write.pullWhenIdle) pullRequested = true;
  return true;
}

async function drain() {
  if (draining) return;
  draining = true;
  while (pullRequested && pendingWrites === 0) {
    pullRequested = false;
    try {
      // eslint-disable-next-line no-await-in-loop
      await pull?.();
    } catch (error) {
      console.error('Failed to pull the Tokens Studio project:', error);
    }
  }
  draining = false;
  if (pendingWrites === 0) {
    // Nothing in the plugin goes by a placeholder without an id any more. `missingIds` still knows it has none.
    placeholders.forEach((id, key) => {
      if (typeof id !== 'string') placeholders.delete(key);
    });
    forgetStudioSlices();
    idle?.resolve();
    idle = null;
  }
}

/**
 * Counts a request to Studio as a write on its way, for requests sent outside the queue, such as an import's: a pull
 * asked for meanwhile waits until it is through, and a pull that was reading the project meanwhile runs again.
 */
export async function trackStudioRequest<T>(send: () => Promise<T>): Promise<T> {
  generation += 1;
  pendingWrites += 1;
  try {
    return await send();
  } finally {
    generation += 1;
    pendingWrites -= 1;
    if (pendingWrites === 0) drain();
  }
}

/**
 * Show a write in the plugin and send it to Studio after the writes before it. Resolves true when Studio saved
 * it, false when it was refused and taken back out. A write that pulls the project resolves after the pull.
 */
export function enqueueStudioWrite<R>(write: StudioWrite<R>): Promise<boolean> {
  generation += 1;
  write.creates?.forEach((key) => {
    placeholders.set(key, undefined);
    missingIds.delete(key);
  });
  try {
    track(write);
    write.apply?.();
  } catch (error) {
    // A bug in showing the write: take back what was shown and send nothing.
    console.error(`${write.failure}:`, error);
    try {
      refused(write, error);
    } catch (revertError) {
      console.error('Failed to take back a write to Tokens Studio:', revertError);
    }
    if (!isBusy()) drain();
    return Promise.resolve(false);
  }
  pendingWrites += 1;

  const settled = queue.then(() => run(write)).catch((error) => {
    // A bug in a write's own steps must not hold up the writes after it.
    console.error('Failed to write to Tokens Studio:', error);
    return false;
  });
  queue = settled;
  return settled.then(async (saved) => {
    pendingWrites -= 1;
    if (pendingWrites === 0) drain();
    if (write.pullWhenIdle) await whenStudioWritesIdle();
    return saved;
  });
}
