import React from 'react';
import { Heading, Stack, ToggleGroup } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { useStudioAudience } from '@/app/hooks/useStudioAudience';
import { getAliasValue } from '@/utils/alias';
import { tokenToCodeLine } from '@/utils/studioPromo/tokensToCode';
import type { PromoToken } from '@/utils/studioPromo/types';
import type { SingleToken } from '@/types/tokens';
import type { ResolveTokenValuesResult } from '@/utils/tokenHelpers';
import { Mono, Panel, StudioBadge } from './kit';

type Format = 'css' | 'swift' | 'compose';

const Line = styled(Mono, {
  display: 'block', padding: '$3 $4', fontSize: '$xsmall', lineHeight: 1.6, overflowWrap: 'anywhere',
});

type Props = { token: { name?: string; type: string; value?: unknown }; resolvedTokens: ResolveTokenValuesResult[] };

// The token being edited as a line of code, live. It has no button: opening another dialog would discard the edit.
export function TokenInCode({ token, resolvedTokens }: Props) {
  const { synced } = useStudioAudience();
  const [format, setFormat] = React.useState<Format>('css');
  const handleFormat = React.useCallback((next: Format) => {
    if (next) setFormat(next);
  }, []);

  const line = React.useMemo(() => {
    if (synced || !token.name || typeof token.value !== 'string') return null;
    const value = getAliasValue(token as unknown as SingleToken, resolvedTokens);
    if (value === null || value === undefined) return null;
    const names = new Set(resolvedTokens.map((item) => item.name));
    return tokenToCodeLine({ ...token, value, rawValue: token.value } as unknown as PromoToken, format, names);
  }, [format, resolvedTokens, synced, token]);

  if (!line) return null;
  return (
    <Stack direction="column" gap={2} data-testid="token-in-code">
      <Stack direction="row" justify="between" align="center">
        <Stack direction="row" gap={2} align="center">
          <Heading size="small">In your code</Heading>
          <StudioBadge>STUDIO</StudioBadge>
        </Stack>
        <ToggleGroup size="small" type="single" value={format} onValueChange={handleFormat}>
          <ToggleGroup.Item iconOnly={false} value="css">CSS</ToggleGroup.Item>
          <ToggleGroup.Item iconOnly={false} value="swift">Swift</ToggleGroup.Item>
          <ToggleGroup.Item iconOnly={false} value="compose">Compose</ToggleGroup.Item>
        </ToggleGroup>
      </Stack>
      <Panel><Line>{line}</Line></Panel>
    </Stack>
  );
}
