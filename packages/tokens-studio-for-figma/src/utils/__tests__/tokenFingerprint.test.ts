import {
  diffFingerprints, fingerprintTokens, mergeTokenChanges, splitTokenKey,
} from '../tokenFingerprint';
import { TokenTypes } from '@/constants/TokenTypes';

const tokens = (value: string, extra: Record<string, string> = {}) => ({
  core: [
    { name: 'color.primary', value, type: TokenTypes.COLOR },
    ...Object.entries(extra).map(([name, v]) => ({ name, value: v, type: TokenTypes.COLOR })),
  ],
});

describe('tokenFingerprint', () => {
  it('finds added, changed and removed tokens with their old and new values', () => {
    const before = fingerprintTokens(tokens('#000', { 'color.gone': '#111' }) as any);
    const after = fingerprintTokens(tokens('#fff', { 'color.new': '#222' }) as any);
    expect(diffFingerprints(before, after)).toEqual([
      {
        key: 'core/color.primary', kind: 'changed', before: '#000', after: '#fff',
      },
      { key: 'core/color.new', kind: 'added', after: '#222' },
      { key: 'core/color.gone', kind: 'removed', before: '#111' },
    ]);
  });

  it('sees no change when nothing changed', () => {
    expect(diffFingerprints(fingerprintTokens(tokens('#000') as any), fingerprintTokens(tokens('#000') as any))).toEqual([]);
  });

  it('notices a changed description', () => {
    const before = fingerprintTokens({ core: [{ name: 'a', value: '1', type: TokenTypes.NUMBER }] } as any);
    const after = fingerprintTokens({
      core: [{
        name: 'a', value: '1', type: TokenTypes.NUMBER, description: 'new',
      }],
    } as any);
    expect(diffFingerprints(before, after)).toHaveLength(1);
  });

  it('ignores the id the plugin adds to tokens, but not other extensions', () => {
    const plain = fingerprintTokens({ core: [{ name: 'a', value: '1', type: TokenTypes.NUMBER }] } as any);
    const withId = fingerprintTokens({
      core: [{
        name: 'a', value: '1', type: TokenTypes.NUMBER, $extensions: { 'studio.tokens': { id: 'x' } },
      }],
    } as any);
    const withModify = fingerprintTokens({
      core: [{
        name: 'a', value: '1', type: TokenTypes.NUMBER, $extensions: { 'studio.tokens': { id: 'x', modify: { type: 'lighten' } } },
      }],
    } as any);
    expect(diffFingerprints(plain, withId)).toEqual([]);
    expect(diffFingerprints(plain, withModify)).toHaveLength(1);
  });

  it('splits keys on the longest known set, also when the set has a slash', () => {
    expect(splitTokenKey('brand/light/color.bg', ['brand', 'brand/light'])).toEqual({ set: 'brand/light', name: 'color.bg' });
  });

  it('merges a token added and removed again into nothing, and a change and its revert into nothing', () => {
    expect(mergeTokenChanges([{ key: 'a', kind: 'added', after: '1' }], [{ key: 'a', kind: 'removed', before: '1' }])).toEqual([]);
    expect(mergeTokenChanges(
      [{
        key: 'a', kind: 'changed', before: '1', after: '2',
      }],
      [{
        key: 'a', kind: 'changed', before: '2', after: '1',
      }],
    )).toEqual([]);
    expect(mergeTokenChanges(
      [{
        key: 'a', kind: 'changed', before: '1', after: '2',
      }],
      [{
        key: 'a', kind: 'changed', before: '2', after: '3',
      }],
    )).toEqual([{
      key: 'a', kind: 'changed', before: '1', after: '3',
    }]);
  });
});
