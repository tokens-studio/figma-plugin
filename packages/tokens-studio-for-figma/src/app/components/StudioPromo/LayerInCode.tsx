import React from 'react';
import { Button, Heading, Stack } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { useStudioAudience } from '@/app/hooks/useStudioAudience';
import { useStudioPromoStore } from '@/app/store/useStudioPromoStore';
import type { SelectionGroup } from '@/types';
import { kebab } from '@/utils/studioPromo/tokensToCode';
import { CopyButton, StudioBadge } from './kit';

const CSS_PROPERTIES: Record<string, string> = {
  fill: 'background',
  borderColor: 'border-color',
  border: 'border',
  borderRadius: 'border-radius',
  borderRadiusTopLeft: 'border-top-left-radius',
  borderRadiusTopRight: 'border-top-right-radius',
  borderRadiusBottomRight: 'border-bottom-right-radius',
  borderRadiusBottomLeft: 'border-bottom-left-radius',
  borderWidth: 'border-width',
  itemSpacing: 'gap',
  spacing: 'padding',
  horizontalPadding: 'padding-inline',
  verticalPadding: 'padding-block',
  paddingTop: 'padding-top',
  paddingRight: 'padding-right',
  paddingBottom: 'padding-bottom',
  paddingLeft: 'padding-left',
  width: 'width',
  height: 'height',
  minWidth: 'min-width',
  maxWidth: 'max-width',
  minHeight: 'min-height',
  maxHeight: 'max-height',
  opacity: 'opacity',
  fontFamilies: 'font-family',
  fontWeights: 'font-weight',
  fontSizes: 'font-size',
  lineHeights: 'line-height',
  letterSpacing: 'letter-spacing',
};

// The applied tokens as declarations, each property and token once.
export function selectionToCss(values: Pick<SelectionGroup, 'type' | 'value' | 'nodes'>[]): string[] {
  return [...new Set(values
    .filter(({ type }) => CSS_PROPERTIES[type])
    .map(({ type, value, nodes }) => {
      // A fill on text is its colour.
      const isText = type === 'fill' && nodes.length > 0 && nodes.every((node) => node.type === 'TEXT');
      return `${isText ? 'color' : CSS_PROPERTIES[type]}: var(--${kebab(value)});`;
    }))];
}

const Footer = styled('div', {
  flexShrink: 0, padding: '$4', borderTop: '1px solid $studioBorder', backgroundColor: '$studioBg',
});
const Code = styled('pre', {
  margin: '$3 0 0', maxHeight: 88, overflow: 'auto', fontFamily: '$mono', fontSize: '$xsmall', lineHeight: 1.7,
});

// Under Inspect: the tokens on the selected layers as CSS, which is what a developer asks for next.
export function LayerInCode({ values }: { values: SelectionGroup[] }) {
  const { synced } = useStudioAudience();
  const open = useStudioPromoStore((state) => state.open);
  const lines = React.useMemo(() => selectionToCss(values), [values]);
  const handleOpen = React.useCallback(() => open('code', 'inspect'), [open]);

  if (synced || lines.length === 0) return null;
  return (
    <Footer data-testid="layer-in-code">
      <Stack direction="row" justify="between" align="center" gap={3}>
        <Stack direction="row" gap={2} align="center">
          <Heading size="small">This selection in CSS</Heading>
          <StudioBadge>STUDIO</StudioBadge>
        </Stack>
        <Stack direction="row" gap={2}>
          <CopyButton text={lines.join('\n')} what="inspect-css" />
          <Button size="small" variant="secondary" onClick={handleOpen}>Get the variables</Button>
        </Stack>
      </Stack>
      <Code className="content">{lines.join('\n')}</Code>
    </Footer>
  );
}
