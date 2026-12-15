import React from 'react';
import { useSelector } from 'react-redux';
import { AnimatePresence, motion } from 'framer-motion';
import { Button, IconButton } from '@tokens-studio/ui';
import { Xmark } from 'iconoir-react';
import { styled } from '@/stitches.config';
import { themesListSelector, tokensSelector } from '@/selectors';
import type { SingleToken } from '@/types/tokens';
import { useStudioAudience } from '@/app/hooks/useStudioAudience';
import { useStudioPromoStore } from '@/app/store/useStudioPromoStore';

export const MILESTONES = [25, 50, 100, 250, 500, 1000];

const LINES: Record<number, string> = {
  25: 'A good start.',
  50: 'This is turning into a system.',
  100: 'That’s a design system.',
  250: 'Someone has been busy.',
  500: 'That’s a serious library.',
  1000: 'Four digits. Well done.',
};

// The highest milestone passed between two counts. Opening a file goes from 0 to many and doesn't count.
export function getMilestone(previous: number, current: number): number | null {
  if (previous === 0) return null;
  return [...MILESTONES].reverse().find((milestone) => previous < milestone && current >= milestone) ?? null;
}

type Tokens = Record<string, SingleToken[]>;

// The tokens whose value the user changed. Adding, deleting and renaming don't count.
export function getEditedTokens(previous: Tokens, current: Tokens): string[] {
  return Object.keys(current).flatMap((set) => {
    const before = previous[set];
    if (!before || before === current[set] || before.length !== current[set].length) return [];
    const values = new Map(before.map((token) => [token.name, JSON.stringify(token.value)]));
    return current[set]
      .filter((token) => values.has(token.name) && values.get(token.name) !== JSON.stringify(token.value))
      .map((token) => token.name);
  });
}

// More changes at once than this is a pull or an import, not someone editing.
const MAX_EDITED_BY_HAND = 3;
const EDIT_STEPS = [1, 5, 15];
const VISIBLE_MS = 12000;

const Toast = styled(motion.div, {
  position: 'absolute',
  right: '$3',
  bottom: '$3',
  zIndex: 2,
  display: 'flex',
  alignItems: 'center',
  gap: '$3',
  maxWidth: 'calc(100% - 16px)',
  padding: '$3 $3 $3 $4',
  borderRadius: '$medium',
  border: '1px solid $studioBorder',
  backgroundColor: '$bgDefault',
  boxShadow: '$contextMenu',
  fontSize: '$small',
});

const countTokens = (tokens: Tokens) => Object.values(tokens).reduce((sum, set) => sum + set.length, 0);

const HIDDEN = { opacity: 0, y: 16 };
const SHOWN = { opacity: 1, y: 0 };

// Watches the work in this file and shows one message at a time, about what just happened.
export function WorkNudge() {
  const tokens = useSelector(tokensSelector);
  const themeCount = useSelector(themesListSelector).length;
  const { synced } = useStudioAudience();
  const {
    nudge, notify, endNudge, open,
  } = useStudioPromoStore();
  const previous = React.useRef({ tokens, themeCount });
  const edits = React.useRef(0);

  React.useEffect(() => {
    const before = previous.current;
    previous.current = { tokens, themeCount };
    if (synced) return;

    const milestone = getMilestone(countTokens(before.tokens), countTokens(tokens));
    if (milestone) {
      notify({
        id: `milestone-${milestone}`, text: `${milestone} tokens. ${LINES[milestone]}`, action: 'See your card', journey: 'card',
      });
      return;
    }

    if (before.themeCount > 0 && themeCount === before.themeCount + 1) {
      notify({
        id: 'theme', text: `${themeCount} themes. Studio exports every one of them as code.`, action: 'See the code', journey: 'code',
      });
      return;
    }

    const edited = getEditedTokens(before.tokens, tokens);
    if (edited.length === 0 || edited.length > MAX_EDITED_BY_HAND) return;
    edits.current += 1;
    if (EDIT_STEPS.includes(edits.current)) {
      notify({
        id: `edit-${edits.current}`,
        text: edits.current === 1 ? `${edited[0]} changed. Does your code know?` : `${edits.current} edits so far. Does your code know?`,
        action: 'See the code',
        journey: 'code',
      });
    }
  }, [notify, synced, themeCount, tokens]);

  React.useEffect(() => {
    if (!nudge) return undefined;
    const timer = setTimeout(() => endNudge(), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [endNudge, nudge]);

  const handleClose = React.useCallback(() => endNudge(true), [endNudge]);
  const handleOpen = React.useCallback(() => {
    if (!nudge) return;
    endNudge();
    open(nudge.journey, `nudge-${nudge.id}`);
  }, [endNudge, nudge, open]);

  return (
    <AnimatePresence>
      {nudge && !synced && (
        <Toast key={nudge.id} role="status" initial={HIDDEN} animate={SHOWN} exit={HIDDEN} data-testid="work-nudge">
          <span style={{ overflowWrap: 'anywhere' }}>{nudge.text}</span>
          <Button size="small" variant="secondary" onClick={handleOpen} css={{ flexShrink: 0 }}>{nudge.action}</Button>
          <IconButton size="small" variant="invisible" icon={<Xmark />} onClick={handleClose} tooltip="Close" aria-label="Close" />
        </Toast>
      )}
    </AnimatePresence>
  );
}
