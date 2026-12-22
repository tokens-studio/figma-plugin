export type FigmaWriteItemKind = 'variable' | 'paintStyle' | 'textStyle' | 'effectStyle';

export type FigmaWriteItem = {
  kind: FigmaWriteItemKind;
  name: string;
  // The collection a variable lives in. Empty for styles.
  collection?: string;
};

// Why Undo is off for a write:
// - removed: the write removed variables or styles. Bringing them back gives them new ids, so layers, styles and
//   aliases that used them would stay unlinked, and Figma would not be as it was.
// - overrides: the write changed overrides in an extended collection, which Figma cannot clear one by one.
export type FigmaUndoBlockedReason = 'removed' | 'overrides';

// What one write to Figma did, measured on the file before and after it.
export type FigmaWriteReceipt = {
  snapshotId: string;
  finishedAt: number;
  created: FigmaWriteItem[];
  updated: FigmaWriteItem[];
  removed: FigmaWriteItem[];
  collectionsCreated: string[];
  modesCreated: string[];
  canUndo: boolean;
  undoBlockedReason?: FigmaUndoBlockedReason;
};

export type FigmaWriteUndoResult = {
  restored: number;
  removed: number;
  // Names of variables, styles or modes Undo could not put back.
  failed: string[];
};
