export type TokenFingerprints = Record<string, [string, string]>;

export type TokenChangeKind = 'added' | 'changed' | 'removed';

export type TokenChange = {
  // `${set}/${tokenName}`
  key: string;
  kind: TokenChangeKind;
  before?: string;
  after?: string;
};

export type TokenChangeAuthor = { id: string; name: string };

export type TokenChangeEntry = {
  by: TokenChangeAuthor;
  at: number;
  changes: TokenChange[];
  // Changes in the entry, also those cut from `changes` to keep the file small.
  total: number;
};

// Who changed which tokens in this file, kept in the file so every person who opens it can read it.
export type TokenChangeLog = {
  version: 1;
  fingerprints: TokenFingerprints;
  entries: TokenChangeEntry[];
  // Figma user id -> when that person last saw the changes.
  seen: Record<string, number>;
};

export type TokenEditor = TokenChangeAuthor & {
  // Tokens this person changed in the last 30 days, and when they last changed one. Absent when they did not.
  total?: number;
  lastAt?: number;
};

export type TokenChangesSinceSeen = {
  me: TokenChangeAuthor | null;
  entries: TokenChangeEntry[];
  // Everyone who changed tokens in this file in the last 30 days, including the current user, most recent first.
  editors: TokenEditor[];
};
