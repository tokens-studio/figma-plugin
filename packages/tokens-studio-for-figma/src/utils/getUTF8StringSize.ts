/**
 * Computes the exact UTF-8 byte length of a JavaScript string without allocating
 * a Buffer or relying on TextEncoder (which is unavailable in Figma's QuickJS sandbox).
 * Handles ASCII (1 byte), 2-byte BMP, 3-byte BMP / lone surrogates, and 4-byte surrogate pairs.
 */
export function getUTF8StringSize(str: string): number {
  let bytes = 0;

  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }

  return bytes;
}
