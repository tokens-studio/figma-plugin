import React from 'react';
import { ToggleGroup } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { Audience, useStudioPromoStore } from '@/app/store/useStudioPromoStore';

const Bar = styled('div', {
  display: 'flex',
  alignItems: 'center',
  gap: '$3',
  flexShrink: 0,
  padding: '$2 $3',
  borderBottom: '1px solid $borderMuted',
  fontSize: '$xsmall',
  color: '$fgMuted',
  overflowX: 'auto',
  whiteSpace: 'nowrap',
});

const LIVE = 'live';

// Development builds only: look at every promotion as someone on another plan. Changes nothing in the account.
export function PrototypeBar() {
  const override = useStudioPromoStore((state) => state.audienceOverride);
  const setOverride = useStudioPromoStore((state) => state.setAudienceOverride);
  const handleChange = React.useCallback((value: string) => {
    if (value) setOverride(value === LIVE ? null : value as Audience);
  }, [setOverride]);

  return (
    <Bar data-testid="prototype-bar">
      View as
      <ToggleGroup size="small" type="single" value={override ?? LIVE} onValueChange={handleChange}>
        <ToggleGroup.Item iconOnly={false} value={LIVE}>Live</ToggleGroup.Item>
        <ToggleGroup.Item iconOnly={false} value="anonymous">No account</ToggleGroup.Item>
        <ToggleGroup.Item iconOnly={false} value="free">Free</ToggleGroup.Item>
        <ToggleGroup.Item iconOnly={false} value="team">Team</ToggleGroup.Item>
        <ToggleGroup.Item iconOnly={false} value="organization">Organization</ToggleGroup.Item>
      </ToggleGroup>
    </Bar>
  );
}
