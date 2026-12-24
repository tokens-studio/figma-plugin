import { TokenSetStatus } from '@/constants/TokenSetStatus';
import type { ThemeObjectsList } from '@/types';
import { followRenamedSet, followUsedTokenSets, rekeyActiveTheme } from './simpleViewReload';

const { ENABLED, DISABLED } = TokenSetStatus;
const light = {
  id: 'o-light', name: 'Light', group: 'Color', selectedTokenSets: { 'Color/Light': ENABLED },
};
const dark = {
  id: 'o-dark', name: 'Dark', group: 'Color', selectedTokenSets: { 'Color/Light': ENABLED, 'Color/Dark': ENABLED },
};
const setsBefore = { 'Color/Light': { id: 's-light' }, 'Color/Dark': { id: 's-dark' } };
const setsAfter = { 'Scheme/Light': { id: 's-light' }, 'Scheme/Dark': { id: 's-dark' } };
const inScheme: ThemeObjectsList = [
  { ...light, group: 'Scheme', selectedTokenSets: { 'Scheme/Light': ENABLED } },
  { ...dark, group: 'Scheme', selectedTokenSets: { 'Scheme/Light': ENABLED, 'Scheme/Dark': ENABLED } },
];

describe('rekeyActiveTheme', () => {
  it('moves an active mode to the new name of its collection', () => {
    expect(rekeyActiveTheme({ Color: 'o-dark' }, inScheme)).toEqual({ Scheme: 'o-dark' });
  });

  it('drops a deleted mode and keeps a theme without a group', () => {
    const ungrouped = { id: 't', name: 'T', selectedTokenSets: {} };
    expect(rekeyActiveTheme({ Color: 'gone', internal_themes_no_group: 't' }, [ungrouped])).toEqual({ internal_themes_no_group: 't' });
  });
});

describe('followRenamedSet', () => {
  it('finds the set under its new name', () => {
    expect(followRenamedSet('Color/Dark', setsBefore, setsAfter)).toBe('Scheme/Dark');
  });

  it('keeps the name of a set that is unchanged, gone or unknown', () => {
    expect(followRenamedSet('Color/Dark', setsBefore, setsBefore)).toBe('Color/Dark');
    expect(followRenamedSet('Color/Dark', setsBefore, {})).toBe('Color/Dark');
    expect(followRenamedSet('Local', setsBefore, setsAfter)).toBe('Local');
  });
});

describe('followUsedTokenSets', () => {
  it('keeps each set\'s status through a rename, also one the user switched off', () => {
    expect(followUsedTokenSets({
      usedTokenSet: { 'Color/Light': DISABLED, 'Color/Dark': ENABLED },
      activeBefore: { Color: 'o-dark' },
      activeAfter: { Scheme: 'o-dark' },
      themesBefore: [light, dark],
      themesAfter: inScheme,
      setsBefore,
      setsAfter,
    })).toEqual({ 'Scheme/Light': DISABLED, 'Scheme/Dark': ENABLED });
  });

  it('follows the active mode when it selects other sets, as after a new default mode', () => {
    expect(followUsedTokenSets({
      usedTokenSet: { 'Color/Light': ENABLED, 'Color/Dark': DISABLED },
      activeBefore: { Color: 'o-light' },
      activeAfter: { Color: 'o-light' },
      themesBefore: [light, dark],
      themesAfter: [{ ...light, selectedTokenSets: { 'Color/Dark': ENABLED, 'Color/Light': ENABLED } }, dark],
      setsBefore,
      setsAfter: setsBefore,
    })).toEqual({ 'Color/Dark': ENABLED, 'Color/Light': ENABLED });
  });

  it('switches off the sets of an active mode that was deleted', () => {
    expect(followUsedTokenSets({
      usedTokenSet: { 'Color/Light': ENABLED, 'Color/Dark': ENABLED },
      activeBefore: { Color: 'o-dark' },
      activeAfter: {},
      themesBefore: [light, dark],
      themesAfter: [light],
      setsBefore,
      setsAfter: { 'Color/Light': { id: 's-light' } },
    })).toEqual({});
  });
});
