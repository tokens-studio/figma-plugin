import { Properties as P } from '@/constants/Properties';
import { TokenTypes } from '@/constants/TokenTypes';
import { borderSides, numericProperties } from './fields';

export const documentationFields = [P.tokenValue, P.value, P.tokenName, P.description] as const;
export const sizeConstraints = [P.minWidth, P.maxWidth, P.minHeight, P.maxHeight] as const;
export const spacingOverrides = numericProperties.spacing.map(({ name }) => name);

// Order is significant. A side overrides a shorthand and text content follows typography.
// Composition is expanded by mapValuesToTokens before the node is planned.
export const propertyGroups = {
  border: [P.border, ...borderSides.map(({ border }) => border), P.borderColor],
  radius: [P.borderRadius, ...numericProperties.radius.map(({ name }) => name)],
  shadow: [P.boxShadow],
  blur: [P.backgroundBlur],
  strokeWidth: [P.borderWidth, ...numericProperties.strokeWidth.map(({ name }) => name)],
  opacity: [P.opacity],
  sizing: [P.sizing, P.width, P.height, ...sizeConstraints],
  spacing: [P.spacing, P.horizontalPadding, P.verticalPadding, P.itemSpacing, ...spacingOverrides],
  rotation: [P.rotation],
  fill: [P.fill],
  position: [P.x, P.y],
  typography: [
    P.typography, P.fontFamilies, P.fontWeights, P.lineHeights, P.fontSizes,
    P.letterSpacing, P.paragraphSpacing, TokenTypes.PARAGRAPH_INDENT, P.textCase, P.textDecoration,
  ],
  asset: [P.asset],
  numeric: [P.dimension, P.number],
  boolean: [P.visibility, P.verticalTrim],
  characters: [P.text, ...documentationFields],
} as const;

export type PropertyGroup = keyof typeof propertyGroups;
export const applicationOrder = Object.keys(propertyGroups) as PropertyGroup[];

export const groupByProperty = new Map<string, PropertyGroup>();
applicationOrder.forEach((group) => {
  propertyGroups[group].forEach((key) => groupByProperty.set(key, group));
});
