export type FigmaWriteItemKind = 'variable' | 'paintStyle' | 'textStyle' | 'effectStyle';

export type FigmaWriteItem = {
  kind: FigmaWriteItemKind;
  name: string;
  // The collection a variable lives in. Empty for styles.
  collection?: string;
};

// What one write to Figma did, measured on the file before and after it.
export type FigmaWriteReceipt = {
  snapshotId: string;
  finishedAt: number;
  created: FigmaWriteItem[];
  updated: FigmaWriteItem[];
  removed: FigmaWriteItem[];
  collectionsCreated: string[];
  modesCreated: string[];
  // False when part of the write cannot be put back, for example overrides in an extended collection.
  canUndo: boolean;
  undoBlockedReason?: string;
};

export type FigmaWriteUndoResult = {
  restored: number;
  recreated: number;
  removed: number;
  failed: string[];
  // Left alone, because someone changed them in Figma after the export.
  kept: string[];
};

// What the last export wrote, kept in the file so every person who opens it sees the same status.
export type ExportRecord = {
  version: 1;
  exportedAt: number;
  exportedBy: string | null;
  // 'themes' or 'sets', with the ids of the themes or the names of the sets.
  source: 'themes' | 'sets';
  sources: string[];
  settingsHash: string;
  // `${set}/${tokenName}` -> [hash of the token, short preview of its value]
  tokens: Record<string, [string, string]>;
};
