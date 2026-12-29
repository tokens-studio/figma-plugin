import { findDifferentState, CompareStateType } from './findDifferentState';
import { TokenTypes } from '@/constants/TokenTypes';

describe('findDifferentState', () => {
  it('returns empty object when base state and compare state are identical', () => {
    const baseState: CompareStateType = {
      tokens: {
        set1: [
          {
            name: 'token1', value: 'value1', description: '', type: TokenTypes.COLOR,
          },
          {
            name: 'token2', value: 'value2', description: '', type: TokenTypes.COLOR,
          },
        ],
        set2: [
          {
            name: 'token3', value: 'value3', description: '', type: TokenTypes.COLOR,
          },
        ],
      },
      themes: [],
      metadata: null,
    };
    const compareState = { ...baseState };

    const result = findDifferentState(baseState, compareState);

    expect(result).toEqual({
      tokens: { },
      themes: [],
      metadata: null,
    });
  });

  it('detects new tokens in compare state', () => {
    const baseState: CompareStateType = {
      tokens: {
        set1: [
          {
            name: 'token1', value: 'value1', description: '', type: TokenTypes.COLOR,
          },
        ],
      },
      themes: [],
      metadata: null,
    };
    const compareState: CompareStateType = {
      tokens: {
        set1: [
          {
            name: 'token1', value: 'value1', description: '', type: TokenTypes.COLOR,
          },
          {
            name: 'token2', value: 'value2', description: '', type: TokenTypes.COLOR,
          },
        ],
      },
      themes: [],
      metadata: null,
    };

    const result = findDifferentState(baseState, compareState);

    expect(result).toEqual({
      tokens: {
        set1: [
          {
            name: 'token2', value: 'value2', description: '', importType: 'NEW', type: TokenTypes.COLOR,
          },
        ],
      },
      themes: [],
      metadata: null,
    });
  });

  it('detects updated token value', () => {
    const baseState: CompareStateType = {
      tokens: {
        set1: [{
          name: 'token1', value: '#ff0000', description: '', type: TokenTypes.COLOR,
        }],
      },
      themes: [],
      metadata: null,
    };
    const compareState: CompareStateType = {
      tokens: {
        set1: [{
          name: 'token1', value: '#00ff00', description: '', type: TokenTypes.COLOR,
        }],
      },
      themes: [],
      metadata: null,
    };

    const result = findDifferentState(baseState, compareState);

    expect(result.tokens.set1).toEqual([
      expect.objectContaining({
        name: 'token1', value: '#00ff00', oldValue: '#ff0000', importType: 'UPDATE',
      }),
    ]);
  });

  it('detects removed tokens', () => {
    const baseState: CompareStateType = {
      tokens: {
        set1: [
          {
            name: 'token1', value: 'value1', description: '', type: TokenTypes.COLOR,
          },
          {
            name: 'token2', value: 'value2', description: '', type: TokenTypes.COLOR,
          },
        ],
      },
      themes: [],
      metadata: null,
    };
    const compareState: CompareStateType = {
      tokens: {
        set1: [{
          name: 'token1', value: 'value1', description: '', type: TokenTypes.COLOR,
        }],
      },
      themes: [],
      metadata: null,
    };

    const result = findDifferentState(baseState, compareState);

    expect(result.tokens.set1).toEqual([
      expect.objectContaining({ name: 'token2', importType: 'REMOVE' }),
    ]);
  });

  it('detects opacity modifier change in $extensions as an update', () => {
    const baseState: CompareStateType = {
      tokens: {
        set1: [{
          name: 'color.primary',
          value: '#ff0000',
          description: '',
          type: TokenTypes.COLOR,
          $extensions: {
            'studio.tokens': {
              modify: { type: 'alpha', value: '0.5', space: 'srgb' },
            },
          },
        }],
      },
      themes: [],
      metadata: null,
    };
    const compareState: CompareStateType = {
      tokens: {
        set1: [{
          name: 'color.primary',
          value: '#ff0000',
          description: '',
          type: TokenTypes.COLOR,
          $extensions: {
            'studio.tokens': {
              modify: { type: 'alpha', value: '0.35', space: 'srgb' },
            },
          },
        }],
      },
      themes: [],
      metadata: null,
    };

    const result = findDifferentState(baseState, compareState);

    expect(result.tokens.set1).toHaveLength(1);
    expect(result.tokens.set1[0]).toMatchObject({ name: 'color.primary', importType: 'UPDATE' });
    expect(result.tokens.set1[0].oldValue).toBeUndefined();
  });

  it('does not flag a change when $extensions modifier is identical', () => {
    const token = {
      name: 'color.primary',
      value: '#ff0000',
      description: '',
      type: TokenTypes.COLOR,
      $extensions: {
        'studio.tokens': {
          modify: { type: 'alpha', value: '0.5', space: 'srgb' },
        },
      },
    };
    const baseState: CompareStateType = { tokens: { set1: [token] }, themes: [], metadata: null };
    const compareToken = JSON.parse(JSON.stringify(token));
    const compareState: CompareStateType = { tokens: { set1: [compareToken] }, themes: [], metadata: null };

    const result = findDifferentState(baseState, compareState);

    expect(result.tokens).toEqual({});
  });

  it('detects when opacity modifier is added to a token', () => {
    const baseState: CompareStateType = {
      tokens: {
        set1: [{
          name: 'color.primary', value: '#ff0000', description: '', type: TokenTypes.COLOR,
        }],
      },
      themes: [],
      metadata: null,
    };
    const compareState: CompareStateType = {
      tokens: {
        set1: [{
          name: 'color.primary',
          value: '#ff0000',
          description: '',
          type: TokenTypes.COLOR,
          $extensions: { 'studio.tokens': { modify: { type: 'alpha', value: '0.5', space: 'srgb' } } },
        }],
      },
      themes: [],
      metadata: null,
    };

    const result = findDifferentState(baseState, compareState);

    expect(result.tokens.set1).toHaveLength(1);
    expect(result.tokens.set1[0]).toMatchObject({ name: 'color.primary', importType: 'UPDATE' });
  });

  it('detects when opacity modifier is removed from a token', () => {
    const baseState: CompareStateType = {
      tokens: {
        set1: [{
          name: 'color.primary',
          value: '#ff0000',
          description: '',
          type: TokenTypes.COLOR,
          $extensions: { 'studio.tokens': { modify: { type: 'alpha', value: '0.5', space: 'srgb' } } },
        }],
      },
      themes: [],
      metadata: null,
    };
    const compareState: CompareStateType = {
      tokens: {
        set1: [{
          name: 'color.primary', value: '#ff0000', description: '', type: TokenTypes.COLOR,
        }],
      },
      themes: [],
      metadata: null,
    };

    const result = findDifferentState(baseState, compareState);

    expect(result.tokens.set1).toHaveLength(1);
    expect(result.tokens.set1[0]).toMatchObject({ name: 'color.primary', importType: 'UPDATE' });
  });

  it('reports a token once when its value, description and deprecation change together', () => {
    const before = {
      name: 'blue', type: TokenTypes.COLOR, value: '#00f', description: 'Old',
    } as const;
    const after = {
      ...before, value: '#00a', description: 'New', $deprecated: { severity: 'warning', message: 'Use navy' },
    } as const;
    const result = findDifferentState(
      { tokens: { colors: [before] }, themes: [] },
      { tokens: { colors: [after] }, themes: [] },
    );

    expect(result.tokens.colors).toEqual([{
      ...after, importType: 'UPDATE', oldValue: before.value, oldDescription: before.description,
    }]);
  });

  it('detects removal of deprecation and a change to where the token inherits its type', () => {
    const token = { name: 'colors.blue', type: TokenTypes.COLOR, value: '#0000ff' } as const;
    const deprecated = { severity: 'warning', message: 'Use navy' } as const;
    const result = findDifferentState(
      { tokens: { first: [{ ...token, $deprecated: deprecated }], second: [token] }, themes: [] },
      { tokens: { first: [token], second: [{ ...token, inheritTypeLevel: 2 }] }, themes: [] },
    );

    expect(result.tokens.first).toEqual([{ ...token, importType: 'UPDATE' }]);
    expect(result.tokens.second).toEqual([{ ...token, inheritTypeLevel: 2, importType: 'UPDATE' }]);
  });

  it('records a reorder once for the set without reporting edits to individual tokens', () => {
    const a = { name: 'a', type: TokenTypes.COLOR, value: '#000' } as const;
    const b = { ...a, name: 'b' };
    const result = findDifferentState(
      { tokens: { colors: [a, b] }, themes: [] },
      { tokens: { colors: [b, a] }, themes: [] },
    );

    expect(result.tokens).toEqual({});
    expect(result.tokenSetChanges).toEqual({ colors: 'REORDER' });
  });

  it('does not report tokenSetChanges when the same sets exist on both sides', () => {
    const baseState: CompareStateType = {
      tokens: {
        set1: [{
          name: 'token1', value: 'value1', description: '', type: TokenTypes.COLOR,
        }],
      },
      themes: [],
      metadata: null,
    };
    const compareState: CompareStateType = {
      tokens: {
        set1: [{
          name: 'token1', value: 'value2', description: '', type: TokenTypes.COLOR,
        }],
      },
      themes: [],
      metadata: null,
    };

    const result = findDifferentState(baseState, compareState);

    expect(result.tokenSetChanges).toBeUndefined();
  });

  it('marks a newly added empty token set as a NEW set-level change', () => {
    const baseState: CompareStateType = {
      tokens: {
        set1: [{
          name: 'token1', value: 'value1', description: '', type: TokenTypes.COLOR,
        }],
      },
      themes: [],
      metadata: { tokenSetOrder: ['set1'] },
    };
    const compareState: CompareStateType = {
      tokens: {
        set1: [{
          name: 'token1', value: 'value1', description: '', type: TokenTypes.COLOR,
        }],
        emptySet: [],
      },
      themes: [],
      metadata: { tokenSetOrder: ['set1', 'emptySet'] },
    };

    const result = findDifferentState(baseState, compareState);

    expect(result.tokenSetChanges).toEqual({ emptySet: 'NEW' });
    // no token-level changes exist for an empty set
    expect(result.tokens.emptySet).toBeUndefined();
  });

  it('marks a removed empty token set as a REMOVE set-level change', () => {
    const baseState: CompareStateType = {
      tokens: {
        set1: [{
          name: 'token1', value: 'value1', description: '', type: TokenTypes.COLOR,
        }],
        emptySet: [],
      },
      themes: [],
      metadata: { tokenSetOrder: ['set1', 'emptySet'] },
    };
    const compareState: CompareStateType = {
      tokens: {
        set1: [{
          name: 'token1', value: 'value1', description: '', type: TokenTypes.COLOR,
        }],
      },
      themes: [],
      metadata: { tokenSetOrder: ['set1'] },
    };

    const result = findDifferentState(baseState, compareState);

    expect(result.tokenSetChanges).toEqual({ emptySet: 'REMOVE' });
  });

  it('does NOT add non-empty sets to tokenSetChanges — their token entries are sufficient', () => {
    // Non-empty added/removed sets already produce token-level NEW/REMOVE entries
    // visible to the GitSyncOptimizer.
    const baseState: CompareStateType = {
      tokens: {
        oldSet: [{
          name: 'token1', value: 'value1', description: '', type: TokenTypes.COLOR,
        }],
      },
      themes: [],
      metadata: null,
    };
    const compareState: CompareStateType = {
      tokens: {
        newSet: [{
          name: 'token2', value: 'value2', description: '', type: TokenTypes.COLOR,
        }],
      },
      themes: [],
      metadata: null,
    };

    const result = findDifferentState(baseState, compareState);

    // tokenSetChanges should be undefined — non-empty sets are already visible via token entries
    expect(result.tokenSetChanges).toBeUndefined();
    expect(result.tokens.newSet).toEqual([expect.objectContaining({ name: 'token2', importType: 'NEW' })]);
    expect(result.tokens.oldSet).toEqual([expect.objectContaining({ name: 'token1', importType: 'REMOVE' })]);
  });
});
