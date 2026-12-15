import React from 'react';
import { IconButton } from '@tokens-studio/ui';
import { Xmark } from 'iconoir-react';
import { styled } from '@/stitches.config';
import { useStudioAudience } from '@/app/hooks/useStudioAudience';
import { Audience, JourneyId, useStudioPromoStore } from '@/app/store/useStudioPromoStore';

type Promo = { journey: JourneyId; title: string; body: string; action: string };

const CODE: Promo = {
  journey: 'code', title: 'Your tokens, as code', body: 'See them in CSS, Swift, Kotlin and more.', action: 'Show me',
};
const ASK: Promo = {
  journey: 'ask', title: 'Let your AI agent read your tokens', body: 'Ask a question and see the answer.', action: 'Try it',
};
const CHECKUP: Promo = {
  journey: 'checkup', title: 'How healthy are your tokens?', body: 'Get a score and a short list of fixes.', action: 'Run checkup',
};
const DOCS: Promo = {
  journey: 'docs', title: 'A docs site from this file', body: 'Preview it with your own colours.', action: 'Preview',
};
const TEAM: Promo = {
  journey: 'team', title: 'Get more with Team', body: 'Pro plugin features and unlimited themes.', action: 'See Team',
};

// Only for files that don't sync with Studio. People who pay are never shown an upgrade.
const PROMOS: Record<Audience, Promo[]> = {
  anonymous: [CODE, CHECKUP, ASK],
  free: [TEAM, CODE, ASK],
  team: [CODE, ASK, DOCS],
  organization: [CODE, ASK, DOCS],
};

const Card = styled('aside', {
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  gap: '$2',
  margin: '$3',
  padding: '$4 $3 $3',
  borderRadius: '$medium',
  backgroundColor: '$studioBg',
  border: '1px solid $studioBorder',
  color: '$fgDefault',
});

const Title = styled('strong', {
  paddingRight: '$6', fontSize: '$small', lineHeight: 1.3, fontWeight: '$sansSemibold', textWrap: 'balance',
});
const Body = styled('span', { fontSize: '$xsmall', lineHeight: 1.4 });
const Action = styled('button', {
  all: 'unset',
  boxSizing: 'border-box',
  cursor: 'pointer',
  marginTop: '$2',
  padding: '$2 $3',
  borderRadius: '$small',
  textAlign: 'center',
  backgroundColor: '$studioEmphasis',
  color: '$studioOnEmphasis',
  fontSize: '$xsmall',
  fontWeight: '$sansBold',
  '&:hover': { filter: 'brightness(1.08)' },
  '&:focus-visible': { boxShadow: '0 0 0 2px $colors$focus' },
});
const Dismiss = styled('div', { position: 'absolute', top: 4, right: 4 });

const DAY = 24 * 60 * 60 * 1000;

// One card at the end of the token sets. The topic changes daily, so it doesn't turn into wallpaper.
export function SidebarPromo() {
  const { audience, synced } = useStudioAudience();
  const open = useStudioPromoStore((state) => state.open);
  const dismiss = useStudioPromoStore((state) => state.dismiss);
  const hidden = useStudioPromoStore((state) => state.dismissed.includes('sidebar'));
  const promos = PROMOS[audience];
  const promo = promos[Math.floor(Date.now() / DAY) % promos.length];

  const handleOpen = React.useCallback(() => open(promo.journey, 'sidebar'), [open, promo.journey]);
  const handleDismiss = React.useCallback(() => dismiss('sidebar'), [dismiss]);

  if (hidden || synced) return null;
  return (
    <Card aria-label="From Studio" data-testid="sidebar-promo">
      <Dismiss>
        <IconButton size="small" variant="invisible" icon={<Xmark />} onClick={handleDismiss} tooltip="Hide" aria-label="Hide this card" />
      </Dismiss>
      <Title>{promo.title}</Title>
      <Body>{promo.body}</Body>
      <Action type="button" onClick={handleOpen}>{promo.action}</Action>
    </Card>
  );
}
