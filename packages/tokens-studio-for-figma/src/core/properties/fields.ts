import { Properties } from '@/constants/Properties';

// Keep the Figma binding order and the matching token properties together.
export const borderSides = [
  {
    label: 'Top', field: 'strokeTopWeight', width: Properties.borderWidthTop, border: Properties.borderTop, padding: Properties.paddingTop,
  },
  {
    label: 'Right', field: 'strokeRightWeight', width: Properties.borderWidthRight, border: Properties.borderRight, padding: Properties.paddingRight,
  },
  {
    label: 'Bottom', field: 'strokeBottomWeight', width: Properties.borderWidthBottom, border: Properties.borderBottom, padding: Properties.paddingBottom,
  },
  {
    label: 'Left', field: 'strokeLeftWeight', width: Properties.borderWidthLeft, border: Properties.borderLeft, padding: Properties.paddingLeft,
  },
] as const;

export const corners = [
  ['topLeftRadius', Properties.borderRadiusTopLeft, 'Top Left'],
  ['topRightRadius', Properties.borderRadiusTopRight, 'Top Right'],
  ['bottomRightRadius', Properties.borderRadiusBottomRight, 'Bottom Right'],
  ['bottomLeftRadius', Properties.borderRadiusBottomLeft, 'Bottom Left'],
] as const;
