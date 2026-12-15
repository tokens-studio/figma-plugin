import React from 'react';
import { Button, Heading } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { JourneyId, useStudioPromoStore } from '@/app/store/useStudioPromoStore';
import { useStudioAudience } from '@/app/hooks/useStudioAudience';
import { Fine } from './kit';

const Row = styled('div', {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '$4',
  width: '100%',
  padding: '$4',
  borderRadius: '$medium',
  textAlign: 'left',
  backgroundColor: '$studioBg',
  border: '1px solid $studioBorder',
});

type Props = {
  journey: JourneyId;
  source: string;
  title: string;
  detail: string;
  action: string;
  // Runs first, for a surface that has to close before the journey opens.
  onOpen?: () => void;
};

// A door into a journey, placed where the user just did the related thing by hand.
export function StudioNudge({
  journey, source, title, detail, action, onOpen,
}: Props) {
  const { audience, synced } = useStudioAudience();
  // "Start free" is wrong for someone who already has an account.
  const label = journey === 'move' && audience !== 'anonymous' ? 'Set up' : action;
  const open = useStudioPromoStore((state) => state.open);
  const handleClick = React.useCallback(() => {
    onOpen?.();
    open(journey, source);
  }, [journey, onOpen, open, source]);

  if (synced) return null;
  return (
    <Row data-testid={`studio-nudge-${source}`}>
      <div>
        <Heading size="small">{title}</Heading>
        <Fine css={{ marginTop: '$1', color: '$fgDefault' }}>{detail}</Fine>
      </div>
      <Button size="small" variant="secondary" onClick={handleClick} css={{ flexShrink: 0 }}>{label}</Button>
    </Row>
  );
}
