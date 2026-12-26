import { renderHook } from '@testing-library/react';
import { TokenTypes } from '@/constants/TokenTypes';
import { usePropertiesForTokenType } from './usePropertiesForType';

const corners = [
  { label: 'All', name: 'borderRadius', clear: ['borderRadiusTopLeft', 'borderRadiusTopRight', 'borderRadiusBottomRight', 'borderRadiusBottomLeft'] },
  { label: 'Top Left', name: 'borderRadiusTopLeft' },
  { label: 'Top Right', name: 'borderRadiusTopRight' },
  { label: 'Bottom Right', name: 'borderRadiusBottomRight' },
  { label: 'Bottom Left', name: 'borderRadiusBottomLeft' },
];
const widths = [
  { label: 'All', name: 'borderWidth', clear: ['borderWidthTop', 'borderWidthRight', 'borderWidthBottom', 'borderWidthLeft'] },
  { label: 'Top', name: 'borderWidthTop' },
  { label: 'Right', name: 'borderWidthRight' },
  { label: 'Bottom', name: 'borderWidthBottom' },
  { label: 'Left', name: 'borderWidthLeft' },
];
const sizing = [
  { label: 'All', name: 'sizing', clear: ['width', 'height'] },
  { label: 'Width', name: 'width' },
  { label: 'Height', name: 'height' },
  { label: 'Min width', name: 'minWidth' },
  { label: 'Max width', name: 'maxWidth' },
  { label: 'Min height', name: 'minHeight' },
  { label: 'Max height', name: 'maxHeight' },
];
const spacing = [
  { label: 'Gap', name: 'itemSpacing', disabled: false },
  {
    label: 'All',
    name: 'spacing',
    clear: ['counterAxisSpacing', 'horizontalPadding', 'verticalPadding', 'paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom'],
  },
  {
    label: 'Horizontal padding', name: 'horizontalPadding', clear: ['paddingLeft', 'paddingRight'], disabled: false,
  },
  {
    label: 'Vertical padding', name: 'verticalPadding', clear: ['paddingTop', 'paddingBottom'], disabled: false,
  },
  { label: 'Row gap', name: 'counterAxisSpacing', disabled: false },
  { label: 'Top', name: 'paddingTop', disabled: false },
  { label: 'Right', name: 'paddingRight', disabled: false },
  { label: 'Bottom', name: 'paddingBottom', disabled: false },
  { label: 'Left', name: 'paddingLeft', disabled: false },
];
const numericGroups = [
  { label: 'Spacing', name: 'spacing', childProperties: spacing },
  { label: 'Sizing', name: 'sizing', childProperties: sizing },
  { label: 'Border radius', name: 'borderRadius', childProperties: corners },
  { label: 'Border width', name: 'borderWidth', childProperties: widths },
  { label: 'Background blur', name: 'backgroundBlur' },
  { label: 'x', name: 'x' },
  { label: 'y', name: 'y' },
];
const paints = [{ label: 'Fill', name: 'fill' }, { label: 'Border', name: 'borderColor' }];
const direct = [
  'text', 'typography', 'opacity', 'boxShadow', 'fontFamilies', 'fontWeights', 'lineHeights', 'fontSizes',
  'letterSpacing', 'paragraphSpacing', 'textDecoration', 'textCase', 'composition',
];

describe('usePropertiesForTokenType', () => {
  const cases = {
    other: [],
    color: paints,
    gradient: paints,
    borderRadius: [corners[0], ...corners.slice(1).map((part) => ({ ...part, disabled: false }))],
    border: [
      { label: 'All', name: 'border', clear: ['borderTop', 'borderRight', 'borderBottom', 'borderLeft'] },
      { label: 'Top', name: 'borderTop', disabled: false },
      { label: 'Right', name: 'borderRight', disabled: false },
      { label: 'Bottom', name: 'borderBottom', disabled: false },
      { label: 'Left', name: 'borderLeft', disabled: false },
    ],
    borderWidth: widths,
    sizing,
    spacing,
    dimension: [{ name: 'dimension', invisible: true }, ...numericGroups],
    number: [{ name: 'number', invisible: true }, ...numericGroups, { label: 'Rotation', name: 'rotation' }],
    boolean: [{ label: 'Visibility', name: 'visibility' }, { label: 'Vertical trim', name: 'verticalTrim' }],
    ...Object.fromEntries(direct.map((name) => [name, [{ name, label: name }]])),
  };

  it.each(Object.entries(cases))('returns the ordered properties for %s', (type, expected) => {
    const { result } = renderHook(() => usePropertiesForTokenType(type as TokenTypes));
    expect(result.current).toEqual(expected);
  });

  it('disables individual corners for multiple radii', () => {
    const { result } = renderHook(() => usePropertiesForTokenType(TokenTypes.BORDER_RADIUS, '12px 5px'));
    expect(result.current).toEqual([corners[0], ...corners.slice(1).map((part) => ({ ...part, disabled: true }))]);
  });

  it('puts All first and disables the other options for multiple spacing values', () => {
    const { result } = renderHook(() => usePropertiesForTokenType(TokenTypes.SPACING, '12px 5px'));
    const [gap, all, ...remaining] = spacing;
    expect(result.current).toEqual([all, ...[gap, ...remaining].map((part) => ({ ...part, disabled: true }))]);
  });
});
