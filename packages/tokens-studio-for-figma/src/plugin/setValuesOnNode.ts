import { PropertyGroup } from '@/core/properties/registry';
import { planNodeProperties } from '@/figma/nodePlan';
import { defaultBaseFontSize } from '@/constants/defaultBaseFontSize';
import { MapValuesToTokensResult } from '@/types';
import { NodeTokenRefMap } from '@/types/NodeTokenRefMap';
import { applyAssetTokenValuesOnNode } from './applyAssetTokenValuesOnNode';
import { applyBackgroundBlurValuesOnNode } from './applyBackgroundBlurValuesOnNode';
import { applyBooleanTokenValuesOnNode } from './applyBooleanTokenValuesOnNode';
import { applyBorderRadiusValuesOnNode } from './applyBorderRadiusValuesOnNode';
import { applyBorderValuesOnNode } from './applyBorderValuesOnNode';
import { applyBorderWidthValuesOnNode } from './applyBorderWidthValuesOnNode';
import { applyColorTokenOnNode } from './applyColorTokenOnNode';
import { applyOpacityValuesOnNode } from './applyOpacityValuesOnNode';
import { applyPositionTokenOnNode } from './applyPositionTokenOnNode';
import { applyRotationValuesOnNode } from './applyRotationValuesOnNode';
import { applySizingValuesOnNode } from './applySizingValuesOnNode';
import { applyDimensionAndNumber, applySpacingValuesOnNode } from './applySpacingValuesOnNode';
import { applyTextCharacterValuesOnNode } from './applyTextCharacterValuesOnNode';
import { applyTypographyTokenOnNode } from './applyTypographyTokenOnNode';
import { applyShadowValuesOnNode } from './applyShadowValuesOnNode';
import removeValuesFromNode from './removeValuesFromNode';

const handlers: Record<PropertyGroup, typeof applyBorderValuesOnNode> = {
  border: applyBorderValuesOnNode,
  radius: applyBorderRadiusValuesOnNode,
  shadow: applyShadowValuesOnNode,
  blur: applyBackgroundBlurValuesOnNode,
  strokeWidth: applyBorderWidthValuesOnNode,
  opacity: applyOpacityValuesOnNode,
  sizing: applySizingValuesOnNode,
  spacing: applySpacingValuesOnNode,
  rotation: applyRotationValuesOnNode,
  fill: applyColorTokenOnNode,
  position: applyPositionTokenOnNode,
  typography: applyTypographyTokenOnNode,
  asset: applyAssetTokenValuesOnNode,
  numeric: applyDimensionAndNumber,
  boolean: applyBooleanTokenValuesOnNode,
  characters: applyTextCharacterValuesOnNode,
};

export default async function setValuesOnNode({
  node,
  values,
  data,
  baseFontSize = defaultBaseFontSize,
}: {
  node: BaseNode; // The node to apply on
  values: MapValuesToTokensResult; // The actual values we'd apply
  data: NodeTokenRefMap; // Data on which token to apply, this is what's stored on the layer (just the token name)
  baseFontSize?: string; // The base font size to use, note that we should find a better way to pass this through
}) {
  try {
    const plan = planNodeProperties(node.type, values, data);
    for (const key of plan.remove) removeValuesFromNode(node, key);
    for (const group of plan.apply) {
      await handlers[group](node, data, plan.values, baseFontSize);
    }
  } catch (e) {
    console.log('Error setting data on node', e);
  }
}
