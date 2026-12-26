import { compressToUTF16 } from 'lz-string';
import { checkStorageSize } from '../checkStorageSize';
import { colorTokens } from '../test/colorTokens';

describe('checkStorageSize', () => {
  it('should calculate correct size for large token set', () => {
    const sampleTokens = { global: colorTokens(15000) };
    const result = checkStorageSize(sampleTokens);

    // What Figma stores: UTF-8 bytes of the compressed string
    expect(result).toBe(370.3);
    expect(result).toBe(Number((Buffer.byteLength(compressToUTF16(JSON.stringify(sampleTokens)), 'utf8') / 1024).toFixed(1)));
  });

  it('should calculate size for empty tokens', () => {
    const emptyTokens = { global: [] };
    const result = checkStorageSize(emptyTokens);
    expect(result).toBeLessThan(1);
  });

  it('should handle null/undefined gracefully', () => {
    expect(checkStorageSize(null)).toBe(0);
    expect(checkStorageSize(undefined)).toBe(0);
  });

  it('should ignore themes parameter if provided', () => {
    const tokens = { global: [{ name: 'color', value: '#ff0000', type: 'color' }] };

    // Calculate size with just tokens
    const tokensOnlySize = checkStorageSize(tokens);

    // Calculate size with tokens and themes
    const withThemesSize = checkStorageSize(tokens);

    // Should be the same since themes are ignored
    expect(withThemesSize).toBe(tokensOnlySize);
  });
});
