/**
 * Splits a string into chunks whose UTF-8 byte length does not exceed maxBytes,
 * without breaking UTF-16 surrogate pairs.
 * @param str String to split
 * @param maxBytes Maximum UTF-8 bytes per chunk
 * @returns Array of string chunks
 */
export function splitIntoChunks(str: string, maxBytes: number): string[] {
  if (!str || maxBytes <= 0) {
    return [];
  }

  const chunks: string[] = [];
  let chunkStart = 0;
  let chunkBytes = 0;
  let i = 0;

  while (i < str.length) {
    const code = str.charCodeAt(i);
    let charUnits = 1;
    let charBytes = 3;

    if (code <= 0x7f) {
      charBytes = 1;
    } else if (code <= 0x7ff) {
      charBytes = 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        charUnits = 2;
        charBytes = 4;
      }
    }

    if (chunkBytes > 0 && chunkBytes + charBytes > maxBytes) {
      chunks.push(str.slice(chunkStart, i));
      chunkStart = i;
      chunkBytes = 0;
    }

    chunkBytes += charBytes;
    i += charUnits;
  }

  chunks.push(str.slice(chunkStart));

  return chunks;
}
