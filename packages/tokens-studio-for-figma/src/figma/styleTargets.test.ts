import { TokenTypes } from '@/constants/TokenTypes';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { styleTargets } from './styleTargets';

const settings = {
  stylesColor: true,
  stylesGradient: false,
  stylesTypography: true,
  stylesEffect: true,
  prefixStylesWithThemeName: true,
  ignoreFirstPartForStyles: true,
};
const color = {
  type: TokenTypes.COLOR, name: 'brand.primary', internal__Parent: 'shared', value: '#ffffff',
} as const;
const themes = ['light', 'dark'].map((name) => ({
  id: name,
  name,
  selectedTokenSets: { shared: TokenSetStatus.ENABLED },
  $figmaStyleReferences: { 'brand.primary': `${name}-id` },
}));

it('uses the last active theme for shared sets unless the user selected a theme explicitly', () => {
  expect(styleTargets([color], settings, themes).colorTokens).toEqual([
    { ...color, path: 'dark/primary', styleId: 'dark-id' },
  ]);
  expect(styleTargets([color], settings, themes, themes[0]).colorTokens).toEqual([
    { ...color, path: 'light/primary', styleId: 'light-id' },
  ]);
});

it('routes legacy CSS and native gradient tokens through the same export setting', () => {
  const gradient = 'linear-gradient(90deg, #000000, #ffffff)';
  const tokens = [
    color,
    { ...color, name: 'legacy', value: gradient },
    { type: TokenTypes.GRADIENT, name: 'native', value: gradient } as const,
    { ...color, name: 'brand.value' },
  ];
  const solids = styleTargets(tokens, settings, []);
  expect(solids.ignoredPaths).toBe(1);
  expect(solids.colorTokens.map(({ name }) => name)).toEqual(['brand.primary']);
  const gradients = styleTargets(tokens, { ...settings, stylesColor: false, stylesGradient: true }, []);
  expect(gradients.colorTokens.map(({ name }) => name)).toEqual(['legacy', 'native']);
});
