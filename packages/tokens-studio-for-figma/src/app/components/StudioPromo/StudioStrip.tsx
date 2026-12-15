import React from 'react';
import { Button } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { useStudioAudience } from '@/app/hooks/useStudioAudience';
import { JourneyId, useStudioPromoStore } from '@/app/store/useStudioPromoStore';
import { StudioBadge } from './kit';

const Strip = styled('div', {
  display: 'flex',
  alignItems: 'center',
  gap: '$3',
  flexShrink: 0,
  padding: '$2 $3 $2 $4',
  borderBottom: '1px solid $studioBorder',
  backgroundColor: '$studioBg',
  fontSize: '$xsmall',
});

type Props = { journey: JourneyId; source: string; action: string; children: React.ReactNode };

// One line above a working area. Gone once the file syncs with Studio.
export function StudioStrip({
  journey, source, action, children,
}: Props) {
  const { synced } = useStudioAudience();
  const open = useStudioPromoStore((state) => state.open);
  const handleClick = React.useCallback(() => open(journey, source), [journey, open, source]);
  if (synced) return null;
  return (
    <Strip data-testid={`studio-strip-${source}`}>
      <StudioBadge>STUDIO</StudioBadge>
      <span style={{ flexGrow: 1 }}>{children}</span>
      <Button size="small" variant="invisible" onClick={handleClick}>{action}</Button>
    </Strip>
  );
}
