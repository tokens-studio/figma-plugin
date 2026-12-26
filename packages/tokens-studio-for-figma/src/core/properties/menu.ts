import { Properties } from '@/constants/Properties';
import { TokenTypes } from '@/constants/TokenTypes';
import { PropertyObject } from '@/types/properties';
import { isPropertyType } from '@/utils/is/isPropertyType';
import { borderSides, corners } from './fields';

function withAll(name: Properties, parts: PropertyObject[]): PropertyObject[] {
  return [{ label: 'All', name, clear: parts.map((part) => part.name) }, ...parts];
}

function radiusProperties(disabled?: boolean) {
  return withAll(Properties.borderRadius, corners.map(([, name, label]) => ({ label, name, disabled })));
}

function widthProperties() {
  return withAll(Properties.borderWidth, borderSides.map(({ label, width }) => ({ label, name: width })));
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
    ...borderSides.map(({ label, padding }) => ({ label, name: padding, disabled })),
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

export function propertiesForTokenType(type: TokenTypes, multi = false): PropertyObject[] {
  switch (type) {
    case TokenTypes.BORDER_RADIUS:
      return radiusProperties(multi);
    case TokenTypes.BORDER:
      return withAll(Properties.border, borderSides.map(({ label, border }) => ({ label, name: border, disabled: false })));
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
}
