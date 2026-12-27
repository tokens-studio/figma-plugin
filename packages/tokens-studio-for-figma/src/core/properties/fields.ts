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

// These are the individual overrides. Shorthands and AUTO still have dedicated
// handlers because they affect several fields or change the layout mode.
export const numericProperties = {
  radius: corners.map(([field, name, label]) => ({
    field, name, label, transform: Properties.borderRadius, clear: field,
  })),
  strokeWidth: borderSides.map(({ field, width, label }) => ({
    field, name: width, label, transform: width, clear: 'strokeWeight' as const,
  })),
  spacing: [
    {
      field: Properties.counterAxisSpacing, name: Properties.counterAxisSpacing, label: 'Row gap', transform: Properties.spacing, clear: undefined,
    },
    ...borderSides.map(({ padding, label }) => ({
      field: padding, name: padding, label, transform: Properties.spacing, clear: padding,
    })),
  ],
} as const;

export type NumericGroup = keyof typeof numericProperties;
export const numericByName = new Map<Properties, typeof numericProperties[NumericGroup][number]>(Object.values(numericProperties).flat().map((entry) => [entry.name, entry]));
