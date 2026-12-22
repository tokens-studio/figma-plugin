import { autoSelectFirstThemesPerGroup, ActiveTheme } from '../autoSelectThemes';
import type { ThemeObject } from '@/types';

const theme = (id: string, group?: string, parent?: string): ThemeObject => ({
  id, name: id, group, selectedTokenSets: {}, ...(parent ? { $figmaParentThemeId: parent } : {}),
});

describe('autoSelectFirstThemesPerGroup', () => {
  const mockThemes: ThemeObject[] = [
    theme('light', 'mode'),
    theme('dark', 'mode'),
    theme('desktop', 'size'),
    theme('mobile', 'size'),
    theme('brand-a', 'brand'),
    theme('no-group-1'), // no group property
    theme('no-group-2'), // no group property
  ];

  it('should return empty object when no themes are provided', () => {
    const result = autoSelectFirstThemesPerGroup([], {});
    expect(result).toEqual({});
  });

  it('should auto-select first theme from each group when no active themes exist', () => {
    const result = autoSelectFirstThemesPerGroup(mockThemes, {});

    expect(result).toEqual({
      mode: 'light',
      size: 'desktop',
      brand: 'brand-a',
      internal_themes_no_group: 'no-group-1',
    });
  });

  it('should return existing active themes without changes when every group has one', () => {
    const existingActiveTheme: ActiveTheme = {
      mode: 'dark',
      size: 'mobile',
      brand: 'brand-a',
      internal_themes_no_group: 'no-group-2',
    };

    const result = autoSelectFirstThemesPerGroup(mockThemes, existingActiveTheme);

    expect(result).toBe(existingActiveTheme);
  });

  it('should handle themes with only ungrouped themes', () => {
    const ungroupedThemes: ThemeObject[] = [
      theme('theme1'),
      theme('theme2'),
    ];

    const result = autoSelectFirstThemesPerGroup(ungroupedThemes, {});

    expect(result).toEqual({
      internal_themes_no_group: 'theme1',
    });
  });

  it('should handle themes with only one group', () => {
    const singleGroupThemes: ThemeObject[] = [
      theme('light', 'mode'),
      theme('dark', 'mode'),
    ];

    const result = autoSelectFirstThemesPerGroup(singleGroupThemes, {});

    expect(result).toEqual({
      mode: 'light',
    });
  });

  it('keeps the existing selection and selects the first theme of each group without one', () => {
    const result = autoSelectFirstThemesPerGroup(mockThemes, { mode: 'dark' });

    expect(result).toEqual({
      mode: 'dark',
      size: 'desktop',
      brand: 'brand-a',
      internal_themes_no_group: 'no-group-1',
    });
  });

  it('skips a theme related to a theme in the existing selection', () => {
    const result = autoSelectFirstThemesPerGroup([
      theme('light', 'mode'),
      theme('light-brand', 'mode/brand', 'light'),
    ], { mode: 'light' });

    expect(result).toEqual({ mode: 'light' });
  });

  it('skips a theme that extends, or is extended by, a theme already selected', () => {
    const result = autoSelectFirstThemesPerGroup([
      theme('light', 'mode'),
      theme('light-brand', 'mode/brand', 'light'),
      theme('desktop', 'size'),
    ], {});

    expect(result).toEqual({ mode: 'light', size: 'desktop' });
  });

  it('skips the theme that a selected theme extends and selects the next one in its group', () => {
    const result = autoSelectFirstThemesPerGroup([
      theme('light', 'mode'),
      theme('dark', 'mode'),
      theme('light-brand', 'mode/brand', 'light'),
    ], { 'mode/brand': 'light-brand' });

    expect(result).toEqual({ 'mode/brand': 'light-brand', mode: 'dark' });
  });

  it('only fills the groups it may fill', () => {
    const result = autoSelectFirstThemesPerGroup(mockThemes, { mode: 'dark' }, (group) => group === 'size');

    expect(result).toEqual({ mode: 'dark', size: 'desktop' });
  });

  it('selects the first theme of each group when no selection is given', () => {
    const result = autoSelectFirstThemesPerGroup([
      theme('light', 'mode'),
      theme('dark', 'mode'),
      theme('desktop', 'size'),
    ]);

    expect(result).toEqual({ mode: 'light', size: 'desktop' });
  });
});
