import { compressToUTF16 } from 'lz-string';
import { splitIntoChunks } from '../splitIntoChunks';

describe('splitIntoChunks', () => {
  it('should split an ASCII string into chunks based on UTF-8 byte size', () => {
    const testString = 'a'.repeat(100);
    const maxBytes = 50;

    const chunks = splitIntoChunks(testString, maxBytes);

    expect(chunks.length).toBe(2);
    expect(chunks[0].length).toBe(50);
    expect(chunks[1].length).toBe(50);
    expect(chunks.join('')).toBe(testString);
  });

  it('should handle empty strings', () => {
    const chunks = splitIntoChunks('', 100);
    expect(chunks.length).toBe(0);
  });

  it('should handle strings smaller than max size', () => {
    const testString = 'small string';
    const maxBytes = 100;

    const chunks = splitIntoChunks(testString, maxBytes);

    expect(chunks.length).toBe(1);
    expect(chunks[0]).toBe(testString);
  });

  it('should handle exact multiples of chunk size', () => {
    const testString = 'a'.repeat(50);
    const maxBytes = 25;

    const chunks = splitIntoChunks(testString, maxBytes);

    expect(chunks.length).toBe(2);
    expect(chunks[0].length).toBe(25);
    expect(chunks[1].length).toBe(25);
  });

  it('should handle odd-sized chunks correctly', () => {
    const testString = 'a'.repeat(51);
    const maxBytes = 25;

    const chunks = splitIntoChunks(testString, maxBytes);

    expect(chunks.length).toBe(3);
    expect(chunks[0].length).toBe(25);
    expect(chunks[1].length).toBe(25);
    expect(chunks[2].length).toBe(1);
  });

  it('should return empty array when maxBytes is zero or negative', () => {
    expect(splitIntoChunks('abc', 0)).toEqual([]);
    expect(splitIntoChunks('abc', -10)).toEqual([]);
  });

  it('should enforce UTF-8 byte limits on 2-byte and 3-byte characters', () => {
    const twoByte = 'é'.repeat(20); // 40 UTF-8 bytes
    const twoByteChunks = splitIntoChunks(twoByte, 15);
    expect(twoByteChunks.join('')).toBe(twoByte);
    twoByteChunks.forEach((chunk) => {
      expect(Buffer.byteLength(chunk, 'utf8')).toBeLessThanOrEqual(15);
    });

    const threeByte = String.fromCharCode(0x4e00).repeat(100); // 300 UTF-8 bytes
    const threeByteChunks = splitIntoChunks(threeByte, 90);
    expect(threeByteChunks.length).toBe(4);
    expect(threeByteChunks.join('')).toBe(threeByte);
    threeByteChunks.forEach((chunk) => {
      expect(Buffer.byteLength(chunk, 'utf8')).toBeLessThanOrEqual(90);
    });
  });

  it('should never split UTF-16 surrogate pairs across chunk boundaries', () => {
    const emojiStr = 'a😀b😀c'; // 1 + 4 + 1 + 4 + 1 = 11 UTF-8 bytes
    const chunks = splitIntoChunks(emojiStr, 4);

    expect(chunks).toEqual(['a', '😀', 'b', '😀', 'c']);
    expect(chunks.join('')).toBe(emojiStr);
    chunks.forEach((chunk) => {
      expect(Buffer.byteLength(chunk, 'utf8')).toBeLessThanOrEqual(4);
    });

    // Lone high surrogates are treated as 3-byte code units without crashing
    const loneSurrogates = '\ud800a\ud800';
    expect(splitIntoChunks(loneSurrogates, 3).join('')).toBe(loneSurrogates);
  });

  it('should round-trip large lz-string compressToUTF16 strings with every chunk <= 95KB UTF-8', () => {
    let seed = 123456789;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed.toString(36).padStart(7, '0');
    };
    const tokens = Array.from({ length: 2400 }, (_, i) => ({
      name: `big.token.${i}.${nextRand()}`,
      value: `#${nextRand().slice(0, 6)}`,
      description: `${nextRand()}-${nextRand()}-${nextRand()}-${nextRand()}`,
    }));
    const compressed = compressToUTF16(JSON.stringify({ bigset: tokens }));
    const maxBytes = 95 * 1024;
    expect(Buffer.byteLength(compressed, 'utf8')).toBeGreaterThan(100_000);

    const chunks = splitIntoChunks(compressed, maxBytes);

    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.join('')).toBe(compressed);
    chunks.forEach((chunk) => {
      expect(Buffer.byteLength(chunk, 'utf8')).toBeLessThanOrEqual(maxBytes);
    });
  });
});
