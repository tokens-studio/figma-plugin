import { ColorModifierTypes } from '@/constants/ColorModifierTypes';
import { ColorSpaceTypes } from '@/constants/ColorSpaceTypes';
import { findDifferentState, CompareStateType } from './findDifferentState';
import { TokenTypes } from '@/constants/TokenTypes';
import type { ImportToken } from '@/types/tokens';

function color(name: string, value: string, alpha?: string): ImportToken {
  const token = {
    name, value, description: '', type: TokenTypes.COLOR as const,
  };
  if (!alpha) return token;
  return {
    ...token,
    $extensions: { 'studio.tokens': { modify: { type: ColorModifierTypes.ALPHA, value: alpha, space: ColorSpaceTypes.SRGB } } },
  };
}

function state(tokens: CompareStateType['tokens'], metadata: CompareStateType['metadata'] = null): CompareStateType {
  return { tokens, themes: [], metadata };
}

const first = () => color('token1', 'value1');
const second = () => color('token2', 'value2');

describe('findDifferentState', () => {
  it('returns an empty diff for identical states', () => {
    const base = state({ set1: [first(), second()], set2: [color('token3', 'value3')] });
    expect(findDifferentState(base, { ...base })).toEqual({ tokens: {}, themes: [], metadata: null });
  });

  it('detects new tokens', () => {
    const result = findDifferentState(state({ set1: [first()] }), state({ set1: [first(), second()] }));
    expect(result).toEqual({
      tokens: {
        set1: [{
          name: 'token2', value: 'value2', description: '', importType: 'NEW', type: TokenTypes.COLOR as const,
        }],
      },
      themes: [],
      metadata: null,
    });
  });

  it('detects updated token values', () => {
    const before = state({ set1: [color('token1', '#ff0000')] });
    const after = state({ set1: [color('token1', '#00ff00')] });
    expect(findDifferentState(before, after).tokens.set1).toEqual([
      expect.objectContaining({
        name: 'token1', value: '#00ff00', oldValue: '#ff0000', importType: 'UPDATE',
      }),
    ]);
  });

  it('detects removed tokens', () => {
    const result = findDifferentState(state({ set1: [first(), second()] }), state({ set1: [first()] }));
    expect(result.tokens.set1).toEqual([expect.objectContaining({ name: 'token2', importType: 'REMOVE' })]);
  });

  const withOpacity = (alpha?: string) => state({ set1: [color('color.primary', '#ff0000', alpha)] });

  it.each([
    ['changed', '0.5', '0.35'],
    ['added', undefined, '0.5'],
    ['removed', '0.5', undefined],
  ])('detects a %s opacity modifier without reporting a value change', (_, before, after) => {
    const result = findDifferentState(withOpacity(before), withOpacity(after));
    expect(result.tokens.set1).toHaveLength(1);
    expect(result.tokens.set1[0]).toMatchObject({ name: 'color.primary', importType: 'UPDATE' });
    expect(result.tokens.set1[0].oldValue).toBeUndefined();
  });

  it('ignores identical modifiers on distinct objects', () => {
    expect(findDifferentState(withOpacity('0.5'), withOpacity('0.5')).tokens).toEqual({});
  });

  it('does not report set changes for a value change', () => {
    const result = findDifferentState(state({ set1: [first()] }), state({ set1: [color('token1', 'value2')] }));
    expect(result.tokenSetChanges).toBeUndefined();
  });

  it.each(['NEW', 'REMOVE'])('reports %s for an empty set', (change) => {
    const single = state({ set1: [first()] }, { tokenSetOrder: ['set1'] });
    const both = state({ set1: [first()], emptySet: [] }, { tokenSetOrder: ['set1', 'emptySet'] });
    const result = change === 'NEW' ? findDifferentState(single, both) : findDifferentState(both, single);
    expect(result.tokenSetChanges).toEqual({ emptySet: change });
    if (change === 'NEW') expect(result.tokens.emptySet).toBeUndefined();
  });

  it('represents non-empty set changes through their token entries', () => {
    const result = findDifferentState(state({ oldSet: [first()] }), state({ newSet: [second()] }));
    expect(result.tokenSetChanges).toBeUndefined();
    expect(result.tokens.newSet).toEqual([expect.objectContaining({ name: 'token2', importType: 'NEW' })]);
    expect(result.tokens.oldSet).toEqual([expect.objectContaining({ name: 'token1', importType: 'REMOVE' })]);
  });
});
