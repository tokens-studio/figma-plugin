import React from 'react';
import Modal from '../Modal';
import { JourneyId, useStudioPromoStore } from '@/app/store/useStudioPromoStore';
import { CodePreview } from './CodePreview';
import { CheckupJourney } from './CheckupJourney';
import { AskJourney } from './AskJourney';
import { DocsJourney } from './DocsJourney';
import { CardJourney } from './CardJourney';
import { MoveJourney } from './MoveJourney';
import { TeamJourney } from './TeamJourney';

type JourneyProps = { onClose: () => void };

function CodeJourney({ onClose }: JourneyProps) {
  return (
    <Modal size="large" isOpen showClose close={onClose} title="Your tokens as code">
      <CodePreview onClose={onClose} campaign="code" />
    </Modal>
  );
}

const JOURNEYS: Record<JourneyId, React.ComponentType<JourneyProps>> = {
  code: CodeJourney,
  checkup: CheckupJourney,
  ask: AskJourney,
  docs: DocsJourney,
  card: CardJourney,
  move: MoveJourney,
  team: TeamJourney,
};

// Mounted once, so any surface can open a journey through the store.
export function StudioJourneys() {
  const journey = useStudioPromoStore((state) => state.journey);
  const close = useStudioPromoStore((state) => state.close);
  if (!journey) return null;
  const Journey = JOURNEYS[journey.id];
  return <Journey onClose={close} />;
}
