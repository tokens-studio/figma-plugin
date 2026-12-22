// `${set}/${tokenName}` -> [hash of the token, short preview of its value]
export type TokenFingerprints = Record<string, [string, string]>;

export type TokenChangeKind = 'added' | 'changed' | 'removed';

export type TokenChange = {
  // `${set}/${tokenName}`
  key: string;
  kind: TokenChangeKind;
  before?: string;
  after?: string;
};

// What the last export to Figma wrote, kept in the file so everyone who opens it sees the same status.
// It holds no names or user ids.
export type ExportRecord = {
  version: 1;
  exportedAt: number;
  // 'themes' or 'sets', with the ids of the themes or the names of the sets.
  source: 'themes' | 'sets';
  sources: string[];
  settingsHash: string;
  tokens: TokenFingerprints;
};
