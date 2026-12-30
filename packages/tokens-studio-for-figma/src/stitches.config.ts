// stitches.config.ts
import { createStitches } from '@stitches/react';
import { lightFigmaTheme as lightTheme, darkFigmaTheme as darkTheme, core } from '@tokens-studio/tokens';

// Keep the panel palette local to the plugin, including menus rendered in portals.
function panelTheme(dark: boolean) {
  const base = dark ? darkTheme : lightTheme;
  const ink = dark ? '#ebedf1' : '#262a33';
  const tint = (amount: number) => `color-mix(in srgb, ${ink} ${amount}%, transparent)`;
  const raised = dark ? '#282a31' : '#ffffff';
  const accent = dark ? '#bba5ff' : '#6441bc';
  const primary = dark ? '#7350cb' : '#6946c4';
  const focus = dark ? '#bba5ff' : '#876adb';
  const shadow = dark ? '0 8px 24px #00000052' : '0 8px 24px #262a331a';

  return {
    colors: {
      ...base.colors,
      fgDefault: ink,
      fgMuted: dark ? '#b2b5bf' : '#606470',
      fgSubtle: dark ? '#a4a8b4' : '#666a75',
      bgCanvas: dark ? '#191a1f' : '#f7f8fa',
      bgDefault: dark ? '#202127' : '#ffffff',
      bgSurface: raised,
      bgSubtle: dark ? '#2c2e36' : '#f2f3f6',
      borderMuted: tint(9),
      borderSubtle: tint(7),
      accentDefault: accent,
      accentEmphasis: primary,
      accentBorder: accent,
      accentBg: dark ? '#403359' : '#eee9fc',
      accentMuted: dark ? '#7554af' : '#c4aff9',
      focus,
      interactionBg: tint(10),
      inputBg: tint(6),
      inputBorderRest: 'transparent',
      buttonSecondaryBgRest: tint(6),
      buttonSecondaryBgHover: tint(10),
      buttonSecondaryBorderRest: 'transparent',
      buttonSecondaryFg: ink,
      buttonPrimaryBgRest: primary,
      buttonPrimaryBgHover: '#5935ad',
      buttonPrimaryBorderRest: 'transparent',
      buttonPrimaryFg: '#ffffff',
      buttonPrimaryMuted: dark ? '#44385d' : '#e8dffc',
      contextMenuBg: raised,
      contextMenuBgHover: tint(10),
      contextMenuBorder: tint(9),
      contextMenuSeparator: tint(9),
      contextMenuFg: ink,
      contextMenuFgMuted: dark ? '#b2b5bf' : '#606470',
      contextMenuFgDisabled: tint(48),
      proBg: dark ? '#402d5a' : '#e1d8ec',
      proBorder: dark ? '#694993' : '#c2b2d8',
      proFg: dark ? '#c2b2d8' : '#694993',
    },
    shadows: {
      ...base.shadows,
      focus: `0 0 0 2px ${focus}`,
      focusMuted: `0 0 0 2px ${focus}`,
      contextMenu: `0 0 0 1px ${tint(9)}, ${shadow}`,
      large: shadow,
    },
  };
}

const lightPanel = panelTheme(false);

export const stitchesInstance = createStitches({
  theme: {
    ...lightPanel,
    ...core,
    fontWeights: {
      ...core.fontWeights,
      // TODO: We should likely make everything 500 and get rid of 600
      sansBold: 500,
    },
    fontSizes: {
      ...core.fontSizes,
      // TODO: We should remove this once we have a way to choose density / font size
      xxsmall: '11px !important',
      xsmall: '11px !important',
      small: '12px !important',
      base: '13px !important',
      medium: '13px !important',
      large: '14px !important',
    },
    radii: {
      ...core.radii,
      small: '6px',
      medium: '8px',
      panel: '12px',
      // TODO: Add to tokens
      full: '999px',
    },
    sizes: {
      ...core.sizes,
      controlSmall: '24px',
      controlMedium: '28px',
      controlLarge: '36px',
      // TODO: Add to tokens
      scrollbarWidth: '8px',
    },
  },
});

const {
  createTheme, styled, css, keyframes, theme, globalCss,
} = stitchesInstance;

const lightThemeMode = createTheme('figma-light', lightPanel);
const darkThemeMode = createTheme('figma-dark', panelTheme(true));

export {
  lightThemeMode, darkThemeMode, styled, css, keyframes, theme, globalCss,
};
