import { styled } from '@/stitches.config';

// Colours of the "upsell/*" variables in the Figma file "Upsell 2" (round 1 board): pink marks a feature of Studio.
export const UPSELL_PINK = '#EC4B8F';
export const UPSELL_PINK_SOFT = '#F999C6';
export const UPSELL_PINK_TINT = '#FEE5F0';
export const UPSELL_INK = '#121214';

export const CODE_FORMATS = [
  { name: 'CSS variables', ext: '.css' },
  { name: 'TypeScript', ext: '.ts' },
  { name: 'SwiftUI', ext: '.swift' },
  { name: 'Jetpack Compose', ext: '.kt' },
  { name: 'Android XML', ext: '.xml' },
  { name: 'Flutter', ext: '.dart' },
  { name: 'React Native', ext: '.ts' },
  { name: 'DTCG JSON', ext: '.json' },
];

export const StudioBadge = styled('span', {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '1px $2',
  borderRadius: '$small',
  backgroundColor: UPSELL_PINK,
  color: 'white',
  fontSize: '$xxsmall',
  fontWeight: '$sansBold',
  letterSpacing: '0.02em',
  lineHeight: 1.4,
  flexShrink: 0,
});

export const pinkButtonCss = {
  backgroundColor: `${UPSELL_PINK} !important`,
  borderColor: `${UPSELL_PINK} !important`,
  color: 'white !important',
  '&:hover, &:focus-visible': { filter: 'brightness(1.08)' },
};

export const Mono = styled('span', {
  fontFamily: '$mono',
});
