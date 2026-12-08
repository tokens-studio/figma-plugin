import React from 'react';
import { styled } from '@/stitches.config';
import type { TokenChange } from '@/types/TokenChangeLog';

const Row = styled('div', {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '10px',
  padding: '8px 0',
  borderBottom: '1px solid $borderMuted',
  fontSize: '$small',
  '&:last-child': { borderBottom: 'none' },
});

const Mark = styled('span', {
  width: '20px',
  height: '20px',
  flexShrink: 0,
  borderRadius: '4px',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontWeight: '$sansBold',
  fontSize: '$xsmall',
  variants: {
    kind: {
      added: { backgroundColor: '$successBg', color: '$successFg' },
      changed: { backgroundColor: '$warningBg', color: '$warningFg' },
      removed: { backgroundColor: '$dangerBg', color: '$dangerFg' },
    },
  },
});

const Name = styled('div', {
  fontFamily: '$mono',
  color: '$fgDefault',
  wordBreak: 'break-all',
});

const Detail = styled('div', {
  color: '$fgMuted',
  fontSize: '$xsmall',
  fontFamily: '$mono',
  wordBreak: 'break-all',
});

const MARKS = { added: '+', changed: '~', removed: '−' } as const;

function Swatch({ value: raw }: { value?: string }) {
  // A value can carry a note after " · ", such as the person who changed it.
  const value = raw?.split(' · ')[0];
  if (!value || !/^(#|rgb|hsl)/i.test(value)) return null;
  return (
    <span
      style={{
        display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: value, marginRight: 4, verticalAlign: 'middle', border: '1px solid rgba(0,0,0,0.1)',
      }}
    />
  );
}

export function TokenChangeRow({ change, name }: { change: TokenChange; name: string }) {
  return (
    <Row data-testid={`token-change-${change.kind}`}>
      <Mark kind={change.kind}>{MARKS[change.kind]}</Mark>
      <div>
        <Name>{name}</Name>
        <Detail>
          {change.kind === 'added' && (
            <>
              <Swatch value={change.after} />
              {change.after}
            </>
          )}
          {change.kind === 'changed' && (
            <>
              <Swatch value={change.before} />
              {change.before}
              {' → '}
              <Swatch value={change.after} />
              {change.after}
            </>
          )}
          {change.kind === 'removed' && (
            <>
              <Swatch value={change.before} />
              {change.before}
            </>
          )}
        </Detail>
      </div>
    </Row>
  );
}
