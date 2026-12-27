import EventEmitter from 'eventemitter3';
import type { SingleToken } from '@/types/tokens';
import { TokenChange, invertChanges } from '@/core/commands/tokenCommands';

type EventTypes = 'actionsHistoryChanged' | 'actionsHistoryPointerChanged';

type HistoryEntry = {
  label: string;
  changes: TokenChange[];
  replay: (changes: TokenChange[], undo: boolean) => boolean;
};

class TokenHistory {
  $e = new EventEmitter<EventTypes>();

  actionsHistory: HistoryEntry[] = [];

  // Number of undone commands from the end of the history.
  actionsHistoryPointer = 0;

  get current() {
    return this.actionsHistory[this.actionsHistory.length - this.actionsHistoryPointer - 1];
  }

  get next() {
    return this.actionsHistory[this.actionsHistory.length - this.actionsHistoryPointer];
  }

  clear() {
    this.actionsHistory = [];
    this.actionsHistoryPointer = 0;
    this.$e.emit('actionsHistoryChanged', this.actionsHistory);
  }

  // A queued Studio create can finish after more edits. Carry the assigned ID through
  // the same token's history, stopping at its creation or deletion boundary.
  confirmId(parent: string, token: SingleToken, id: string) {
    const withId = (item: SingleToken) => ({ ...item, $extensions: { ...item.$extensions, id } });
    let { name } = token;
    for (let i = this.actionsHistory.length - this.actionsHistoryPointer - 1; i >= 0; i -= 1) {
      const currentName = name;
      const change = this.actionsHistory[i].changes.find((row) => row.set === parent && row.after?.name === currentName);
      if (change?.after) {
        change.after = withId(change.after);
        if (!change.before) break;
        change.before = withId(change.before);
        name = change.before.name;
      }
    }
  }

  push(entry: HistoryEntry) {
    this.actionsHistory = [...this.actionsHistory.slice(0, this.actionsHistory.length - this.actionsHistoryPointer), entry].slice(-100);
    this.actionsHistoryPointer = 0;
    this.$e.emit('actionsHistoryChanged', this.actionsHistory);
  }

  undo() {
    return this.move(1);
  }

  redo() {
    return this.move(-1);
  }

  private move(step: 1 | -1) {
    const previous = this.actionsHistoryPointer;
    const index = this.actionsHistory.length - previous;
    const entry = this.actionsHistory[step === 1 ? index - 1 : index];
    if (entry) {
      if (!entry.replay(step === 1 ? invertChanges(entry.changes) : entry.changes, step === 1)) {
        this.clear();
        return 0;
      }
      this.actionsHistoryPointer += step;
      this.$e.emit('actionsHistoryPointerChanged', previous, this.actionsHistoryPointer);
    }
    return this.actionsHistoryPointer;
  }
}

export const UndoableEnhancerState = new TokenHistory();
