import React from 'react';
import { DropdownMenu } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { JourneyId, useStudioPromoStore } from '@/app/store/useStudioPromoStore';
import { StudioBadge } from './kit';

const Heading = styled('div', { padding: '$2 $3' });
const Label = styled('span', { flexGrow: 1, marginRight: '$4' });

type Props = { journey: JourneyId; source: string; badge?: boolean; children: React.ReactNode };

// Names a run of Studio items once, instead of a badge on each.
export const StudioMenuHeading = () => (
  <Heading aria-hidden>
    <StudioBadge>STUDIO</StudioBadge>
  </Heading>
);

export function StudioMenuItem({
  journey, source, badge = true, children,
}: Props) {
  const open = useStudioPromoStore((state) => state.open);
  const handleSelect = React.useCallback(() => open(journey, source), [journey, open, source]);
  return (
    <DropdownMenu.Item onSelect={handleSelect} data-testid={`studio-menu-${journey}`}>
      <Label>{children}</Label>
      {badge && <StudioBadge>STUDIO</StudioBadge>}
    </DropdownMenu.Item>
  );
}
