// Shared plugin data keys whose values can grow past Figma's 100KB limit per entry, so they are written in chunks.
export const CHUNKED_KEYS = ['values', 'themes', 'lastExport', 'tokenChangeLog'];
