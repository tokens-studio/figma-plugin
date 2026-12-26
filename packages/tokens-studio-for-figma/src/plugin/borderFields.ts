// Keep the Figma binding order and the matching token properties together.
export const borderSides = [
  { field: 'strokeTopWeight', width: 'borderWidthTop', border: 'borderTop' },
  { field: 'strokeRightWeight', width: 'borderWidthRight', border: 'borderRight' },
  { field: 'strokeBottomWeight', width: 'borderWidthBottom', border: 'borderBottom' },
  { field: 'strokeLeftWeight', width: 'borderWidthLeft', border: 'borderLeft' },
] as const;

export const corners = [
  ['topLeftRadius', 'borderRadiusTopLeft'],
  ['topRightRadius', 'borderRadiusTopRight'],
  ['bottomRightRadius', 'borderRadiusBottomRight'],
  ['bottomLeftRadius', 'borderRadiusBottomLeft'],
] as const;
