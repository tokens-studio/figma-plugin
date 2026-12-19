/**
 * Splits a string into chunks of specified maximum byte size
 * @param str String to split
 * @param maxBytes Maximum bytes per chunk
 * @returns Array of string chunks
 */
export function splitIntoChunks(str: string, maxBytes: number): string[] {
  if (!str) {
    return [];
  }

  const maxChars = Math.floor(maxBytes / 2); // Convert bytes to character count for UTF-16
  if (maxChars <= 0) {
    return [];
  }

  const chunks: string[] = [];
  for (let i = 0; i < str.length; i += maxChars) {
    chunks.push(str.slice(i, i + maxChars));
  }

  return chunks;
}
