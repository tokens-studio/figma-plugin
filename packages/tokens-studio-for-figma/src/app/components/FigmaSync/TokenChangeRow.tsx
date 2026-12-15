import React from 'react';
import { styled } from '@/stitches.config';
import type { TokenChange } from '@/types/TokenChangeLog';
import { Mono, Swatch } from '../StudioPromo/kit';

const Row = styled('div', {
  display: 'grid',
  gridTemplateColumns: '20px minmax(0, 1fr) auto',
  gap: '$3',
  padding: '$3 0',
  fontSize: '$xsmall',
  '& + &': { borderTop: '1px solid $borderSubtle' },
});

const Mark = styled('span', {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 20,
  height: 20,
  borderRadius: '$small',
  fontWeight: '$sansBold',
  variants: {
    kind: {
      added: { backgroundColor: '$successBg', color: '$successFg' },
      changed: { backgroundColor: '$accentBg', color: '$accentDefault' },
      removed: { backgroundColor: '$dangerBg', color: '$dangerFg' },
    },
  },
});

const Values = styled('div', {
  display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '$2', marginTop: '$1', color: '$fgMuted', fontFamily: '$mono', overflowWrap: 'anywhere',
});
const Author = styled('span', { color: '$fgMuted', whiteSpace: 'nowrap' });

const MARKS = { added: ['+', 'Added'], changed: ['~', 'Changed'], removed: ['−', 'Removed'] } as const;
const COLOR = /^(#[0-9a-f]{3,8}$|rgba?\(|hsla?\()/i;

function Value({ children }: { children: string }) {
  return (
    <>
      {COLOR.test(children) && <Swatch style={{ backgroundColor: children }} />}
      <span>{children}</span>
    </>
  );
}

export function TokenChangeRow({ change, name, author }: { change: TokenChange; name: string; author?: string }) {
  const [mark, label] = MARKS[change.kind];
  return (
    <Row data-testid={`token-change-${change.kind}`}>
      <Mark kind={change.kind} aria-label={label}>{mark}</Mark>
      <div>
        <Mono css={{ overflowWrap: 'anywhere' }}>{name}</Mono>
        <Values>
          {change.before !== undefined && <Value>{change.before}</Value>}
          {change.kind === 'changed' && <span aria-label="to">→</span>}
          {change.after !== undefined && <Value>{change.after}</Value>}
        </Values>
      </div>
      {author && <Author>{author}</Author>}
    </Row>
  );
}
