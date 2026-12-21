import React from 'react';
import { Heading, Stack } from '@tokens-studio/ui';
import { Check, WarningTriangle } from 'iconoir-react';
import { styled, keyframes } from '@/stitches.config';
import Modal from '../Modal';
import { track } from '@/utils/analytics';
import { usePromoTokens } from '@/app/hooks/usePromoTokens';
import { useStudioPromoStore } from '@/app/store/useStudioPromoStore';
import { CheckResult, describeScore, runTokenCheckup } from '@/utils/studioPromo/tokenCheckup';
import {
  EmptyFile, Fine, Intro, JourneyActions, Mono, Panel, Swatch,
} from './kit';

const RADIUS = 34;
const LENGTH = 2 * Math.PI * RADIUS;

const draw = keyframes({ from: { strokeDashoffset: LENGTH } });

const Ring = styled('circle', {
  fill: 'none',
  strokeWidth: 8,
  strokeLinecap: 'round',
  transform: 'rotate(-90deg)',
  transformOrigin: 'center',
  '@media (prefers-reduced-motion: no-preference)': { animation: `${draw} 900ms cubic-bezier(0.2, 0.8, 0.2, 1)` },
});

const Track = styled('circle', { fill: 'none', strokeWidth: 8, stroke: '$borderSubtle' });

export function ScoreRing({ score, size = 88 }: { score: number; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 88 88" role="img" aria-label={`Score ${score} out of 100`} style={{ flexShrink: 0 }}>
      <Track cx="44" cy="44" r={RADIUS} />
      <Ring cx="44" cy="44" r={RADIUS} css={{ stroke: '$studioEmphasis' }} strokeDasharray={LENGTH} strokeDashoffset={LENGTH * (1 - score / 100)} />
      <text x="44" y="52" textAnchor="middle" fontSize="24" fontWeight="600" fill="currentColor">{score}</text>
    </svg>
  );
}

const CheckRow = styled('div', {
  display: 'grid',
  gridTemplateColumns: '20px minmax(0, 1fr)',
  gap: '$3',
  padding: '$4',
  '& + &': { borderTop: '1px solid $borderSubtle' },
});

const Example = styled('div', {
  display: 'flex', alignItems: 'center', gap: '$2', fontSize: '$xsmall', color: '$fgMuted', minWidth: 0,
});

const Ellipsis = styled('span', { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });

function Result({ check }: { check: CheckResult }) {
  const ok = check.count === 0;
  return (
    <CheckRow data-testid={`checkup-${check.id}`}>
      <Stack css={{ color: ok ? '$successFg' : '$studioFg', paddingTop: 1 }}>
        {ok ? <Check aria-label="Passed" /> : <WarningTriangle aria-label="Needs attention" />}
      </Stack>
      <Stack direction="column" gap={2} css={{ minWidth: 0 }}>
        <Heading size="small">{check.title}</Heading>
        {!ok && (
          <>
            <Fine>{check.detail}</Fine>
            {check.examples.map((example) => (
              <Example key={example.name}>
                {example.color && <Swatch style={{ backgroundColor: example.color }} />}
                <Mono css={{ color: '$fgDefault', whiteSpace: 'nowrap' }}>{example.name}</Mono>
                {example.note && <Ellipsis>{example.note}</Ellipsis>}
              </Example>
            ))}
          </>
        )}
      </Stack>
    </CheckRow>
  );
}

export function CheckupJourney({ onClose }: { onClose: () => void }) {
  const { tokens } = usePromoTokens();
  const setLastScore = useStudioPromoStore((state) => state.setLastScore);
  const checkup = React.useMemo(() => runTokenCheckup(tokens), [tokens]);

  React.useEffect(() => {
    if (checkup.total === 0) return;
    setLastScore(checkup.score);
    track('Studio Checkup Ran', { score: checkup.score, tokens: checkup.total });
  }, [checkup, setLastScore]);

  return (
    <Modal
      size="large"
      isOpen
      showClose
      close={onClose}
      title="Token checkup"
      stickyFooter
      footer={<JourneyActions campaign="checkup" section="tokens" openLabel="Open tokens in Studio" onClose={onClose} />}
    >
      {checkup.total === 0 ? <EmptyFile>There are no tokens to check yet. Add a few and run this again.</EmptyFile> : (
        <Stack direction="column" gap={4}>
          <Stack direction="row" gap={5} align="center">
            <ScoreRing score={checkup.score} />
            <Stack direction="column" gap={2}>
              <Heading size="large">{describeScore(checkup.score)}</Heading>
              <Intro>{`We checked all ${checkup.total} tokens in this file.`}</Intro>
            </Stack>
          </Stack>
          <Panel>
            {checkup.checks.map((check) => <Result key={check.id} check={check} />)}
          </Panel>
          <Fine>In Studio, the command line runs 24 rules like these on your token files, on your machine or in CI.</Fine>
        </Stack>
      )}
    </Modal>
  );
}
