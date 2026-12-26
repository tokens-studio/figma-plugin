import { useMemo } from 'react';
import { Properties } from '@/constants/Properties';
import { TokenTypes } from '@/constants/TokenTypes';
import { PropertyObject } from '@/types/properties';
import { isPropertyType } from '@/utils/is';
import { SingleToken } from '@/types/tokens';

function withAll(name: Properties, parts: PropertyObject[]): PropertyObject[] {
  return [{ label: 'All', name, clear: parts.map((part) => part.name) }, ...parts];
}

function radiusProperties(disabled?: boolean) {
  return withAll(Properties.borderRadius, [
    { label: 'Top Left', name: Properties.borderRadiusTopLeft, disabled },
    { label: 'Top Right', name: Properties.borderRadiusTopRight, disabled },
    { label: 'Bottom Right', name: Properties.borderRadiusBottomRight, disabled },
    { label: 'Bottom Left', name: Properties.borderRadiusBottomLeft, disabled },
  ]);
}

function widthProperties() {
  return withAll(Properties.borderWidth, [
    { label: 'Top', name: Properties.borderWidthTop },
    { label: 'Right', name: Properties.borderWidthRight },
    { label: 'Bottom', name: Properties.borderWidthBottom },
    { label: 'Left', name: Properties.borderWidthLeft },
  ]);
}

function spacingProperties(disabled: boolean): PropertyObject[] {
  const horizontal = [Properties.paddingLeft, Properties.paddingRight];
  const vertical = [Properties.paddingTop, Properties.paddingBottom];
  const all = {
    label: 'All',
    name: Properties.spacing,
    clear: [Properties.counterAxisSpacing, Properties.horizontalPadding, Properties.verticalPadding, ...horizontal, ...vertical],
  };
  const gap = { label: 'Gap', name: Properties.itemSpacing, disabled };
  return [
    ...(disabled ? [all, gap] : [gap, all]),
    {
      label: 'Horizontal padding', name: Properties.horizontalPadding, clear: horizontal, disabled,
    },
    {
      label: 'Vertical padding', name: Properties.verticalPadding, clear: vertical, disabled,
    },
    { label: 'Row gap', name: Properties.counterAxisSpacing, disabled },
    { label: 'Top', name: Properties.paddingTop, disabled },
    { label: 'Right', name: Properties.paddingRight, disabled },
    { label: 'Bottom', name: Properties.paddingBottom, disabled },
    { label: 'Left', name: Properties.paddingLeft, disabled },
  ];
}

const sizingProperties = [
  { label: 'All', name: Properties.sizing, clear: [Properties.width, Properties.height] },
  { label: 'Width', name: Properties.width },
  { label: 'Height', name: Properties.height },
  { label: 'Min width', name: Properties.minWidth },
  { label: 'Max width', name: Properties.maxWidth },
  { label: 'Min height', name: Properties.minHeight },
  { label: 'Max height', name: Properties.maxHeight },
];

export function usePropertiesForTokenType(type: TokenTypes, value?: SingleToken['value']): PropertyObject[] {
  const multi = typeof value === 'string' && value.includes(' ');
  return useMemo<PropertyObject[]>(() => {
    switch (type) {
      case TokenTypes.BORDER_RADIUS:
        return radiusProperties(multi);
      case TokenTypes.BORDER:
        return withAll(Properties.border, [
          { label: 'Top', name: Properties.borderTop, disabled: false },
          { label: 'Right', name: Properties.borderRight, disabled: false },
          { label: 'Bottom', name: Properties.borderBottom, disabled: false },
          { label: 'Left', name: Properties.borderLeft, disabled: false },
        ]);
      case TokenTypes.BORDER_WIDTH:
        return widthProperties();
      case TokenTypes.SPACING:
        return spacingProperties(multi);
      case TokenTypes.SIZING:
        return [...sizingProperties];
      case TokenTypes.COLOR:
      case TokenTypes.GRADIENT:
        return [{ label: 'Fill', name: Properties.fill }, { label: 'Border', name: Properties.borderColor }];
      case TokenTypes.DIMENSION:
      case TokenTypes.NUMBER:
        return [
          { name: type === TokenTypes.DIMENSION ? Properties.dimension : Properties.number, invisible: true },
          { label: 'Spacing', name: Properties.spacing, childProperties: spacingProperties(multi) },
          { label: 'Sizing', name: Properties.sizing, childProperties: [...sizingProperties] },
          { label: 'Border radius', name: Properties.borderRadius, childProperties: radiusProperties() },
          { label: 'Border width', name: Properties.borderWidth, childProperties: widthProperties() },
          { label: 'Background blur', name: Properties.backgroundBlur },
          { label: 'x', name: Properties.x },
          { label: 'y', name: Properties.y },
          ...(type === TokenTypes.NUMBER ? [{ label: 'Rotation', name: Properties.rotation }] : []),
        ];
      case TokenTypes.BOOLEAN:
        return [
          { label: 'Visibility', name: Properties.visibility },
          { label: 'Vertical trim', name: Properties.verticalTrim },
        ];
      default:
        return isPropertyType(type) ? [{ name: type, label: type }] : [];
    }
  }, [multi, type]);
}
