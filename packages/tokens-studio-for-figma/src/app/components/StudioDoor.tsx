import React from 'react';
import { styled } from '@/stitches.config';
import { track } from '@/utils/analytics';
import { TOKENS_STUDIO_APP_URL } from '@/constants/TokensStudio';
import { useShowStudioUpsell } from '@/app/hooks/useShowStudioUpsell';

// Purple marks a door to Studio, and only a door to Studio, so an offer never looks like the user's own controls.
export const STUDIO_PURPLE = '#7B61FF';

const DoorBox = styled('div', {
  display: 'flex',
  alignItems: 'center',
  gap: '$4',
  padding: '$4',
  borderRadius: '$medium',
  backgroundColor: 'rgba(123, 97, 255, 0.10)',
  border: '1px solid rgba(123, 97, 255, 0.25)',
  fontSize: '$small',
  color: '$fgDefault',
});

const DoorText = styled('div', {
  display: 'flex',
  flexDirection: 'column',
  gap: '$1',
  flexGrow: 1,
});

const DoorDetail = styled('div', {
  color: '$fgMuted',
  fontSize: '$xsmall',
});

const DoorButton = styled('a', {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '$2 $4',
  borderRadius: '$medium',
  backgroundColor: STUDIO_PURPLE,
  color: 'white',
  fontWeight: '$sansBold',
  fontSize: '$small',
  textDecoration: 'none',
  whiteSpace: 'nowrap',
  flexShrink: 0,
  '&:hover, &:focus-visible': { filter: 'brightness(1.1)' },
});

export const STUDIO_URL = `https://${TOKENS_STUDIO_APP_URL}`;

export function studioLink(campaign: string) {
  return `${STUDIO_URL}/?ref=figma-plugin&utm_source=figma-plugin&utm_medium=door&utm_campaign=${campaign}`;
}

type Props = {
  title: React.ReactNode;
  detail?: React.ReactNode;
  action: string;
  campaign: string;
  href?: string;
};

// An offer of Studio next to something the user just did. Renders nothing for customers who already pay.
export function StudioDoor({
  title, detail, action, campaign, href,
}: Props) {
  const showUpsell = useShowStudioUpsell();
  const handleClick = React.useCallback(() => {
    track('Studio Door Clicked', { campaign });
  }, [campaign]);

  if (!showUpsell) return null;

  return (
    <DoorBox data-testid={`studio-door-${campaign}`}>
      <DoorText>
        <div>{title}</div>
        {detail && <DoorDetail>{detail}</DoorDetail>}
      </DoorText>
      <DoorButton href={href ?? studioLink(campaign)} target="_blank" rel="noreferrer" onClick={handleClick}>
        {action}
      </DoorButton>
    </DoorBox>
  );
}
