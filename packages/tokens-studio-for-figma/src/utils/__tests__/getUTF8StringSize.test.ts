import { compressToUTF16 } from 'lz-string';
import { getUTF8StringSize } from '../getUTF8StringSize';

describe('getUTF8StringSize', () => {
  it('returns 0 for an empty string', () => {
    expect(getUTF8StringSize('')).toBe(0);
  });

  it('measures 1-byte ASCII, 2-byte BMP, 3-byte BMP, and 4-byte surrogate pairs identically to Buffer.byteLength', () => {
    const samples = [
      'hello world',
      '\u007f',
      '\u0080\u00e9\u07ff',
      '\u0800\u4e00\u801f\uffff',
      '😀🚀𝄞',
      'mix: a + é + 中 + 😀!',
      '\ud800a', // lone high surrogate followed by non-low surrogate
      'a\ud800', // lone high surrogate at end of string
      '\udc00', // lone low surrogate
    ];

    samples.forEach((sample) => {
      expect(getUTF8StringSize(sample)).toBe(Buffer.byteLength(sample, 'utf8'));
    });
  });

  it('matches Buffer.byteLength on lz-string compressToUTF16 output', () => {
    const payload = JSON.stringify(
      Array.from({ length: 300 }, (_, i) => ({
        name: `token.${i}`,
        value: `#${((i * 2654435761) % 0x1000000).toString(16).padStart(6, '0')}`,
        description: `High entropy ${i} ${(i * 9973).toString(36)}`,
      })),
    );
    const compressed = compressToUTF16(payload);

    expect(getUTF8StringSize(compressed)).toBe(Buffer.byteLength(compressed, 'utf8'));
    expect(getUTF8StringSize(compressed)).toBeGreaterThan(compressed.length * 2);
  });
});
