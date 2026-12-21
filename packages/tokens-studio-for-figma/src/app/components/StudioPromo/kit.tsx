import React from 'react';
import { Button, Stack } from '@tokens-studio/ui';
import copy from 'copy-to-clipboard';
import { Check, Copy } from 'iconoir-react';
import { keyframes, styled } from '@/stitches.config';
import { track } from '@/utils/analytics';
import { useStudioAudience } from '@/app/hooks/useStudioAudience';
import { useStudioPromoStore } from '@/app/store/useStudioPromoStore';
import { sectionUrl, StudioSection } from './studioLinks';

export const StudioBadge = styled('span', {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '0 $2',
  height: 16,
  borderRadius: '$small',
  backgroundColor: '$studioEmphasis',
  color: '$studioOnEmphasis',
  fontSize: '$xxsmall',
  fontWeight: '$sansSemibold',
  lineHeight: 1,
  flexShrink: 0,
});

export const Mono = styled('span', { fontFamily: '$mono' });
export const Intro = styled('p', {
  margin: 0, fontSize: '$small', lineHeight: 1.5, color: '$fgDefault',
});
export const Fine = styled('p', {
  margin: 0, fontSize: '$xsmall', lineHeight: 1.45, color: '$fgMuted',
});

export const Panel = styled('div', {
  borderRadius: '$medium',
  border: '1px solid $borderSubtle',
  backgroundColor: '$bgSubtle',
  overflow: 'hidden',
});

export const Swatch = styled('span', {
  display: 'inline-block',
  width: 12,
  height: 12,
  flexShrink: 0,
  borderRadius: 3,
  boxShadow: 'inset 0 0 0 1px rgba(128, 128, 128, 0.35)',
});

export const Tile = styled('button', {
  all: 'unset',
  boxSizing: 'border-box',
  cursor: 'pointer',
  padding: '$3',
  borderRadius: '$small',
  border: '1px solid transparent',
  backgroundColor: '$bgSubtle',
  color: '$fgDefault',
  fontSize: '$xsmall',
  '&:hover': { borderColor: '$borderMuted' },
  '&:focus-visible': { boxShadow: '0 0 0 2px $colors$focus' },
  variants: {
    selected: {
      true: { borderColor: '$accentEmphasis', backgroundColor: '$accentBg' },
    },
  },
});

const rise = keyframes({
  from: { opacity: 0, transform: 'translateY(6px)' },
  to: { opacity: 1, transform: 'none' },
});

export const Rise = styled('div', {
  '@media (prefers-reduced-motion: no-preference)': {
    animation: `${rise} 240ms cubic-bezier(0.2, 0.8, 0.2, 1) both`,
  },
});

type OptionProps<T extends string> = {
  value: T;
  selected: boolean;
  onSelect: (value: T) => void;
  children: React.ReactNode;
  testId?: string;
};

export function OptionTile<T extends string>({
  value, selected, onSelect, children, testId,
}: OptionProps<T>) {
  const handleClick = React.useCallback(() => onSelect(value), [onSelect, value]);
  return (
    <Tile type="button" selected={selected} aria-pressed={selected} onClick={handleClick} data-testid={testId}>
      {children}
    </Tile>
  );
}

export function CopyButton({ text, label = 'Copy', what }: { text: string; label?: string; what: string }) {
  const [copied, setCopied] = React.useState(false);
  const handleCopy = React.useCallback(() => {
    copy(text);
    setCopied(true);
    track('Studio Journey Copied', { what });
  }, [text, what]);

  React.useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <Button size="small" variant="secondary" icon={copied ? <Check /> : <Copy />} onClick={handleCopy}>
      {copied ? 'Copied' : label}
    </Button>
  );
}

type ActionsProps = {
  campaign: string;
  section: StudioSection;
  // Label once the file is in Studio, for example "Open exports in Studio".
  openLabel: string;
  onClose: () => void;
  closeLabel?: string;
};

// The end of a journey. Someone without a project is taken through the move; everyone else goes to the right page.
export function JourneyActions({
  campaign, section, openLabel, onClose, closeLabel = 'Close',
}: ActionsProps) {
  const { audience, synced, projectId } = useStudioAudience();
  const open = useStudioPromoStore((state) => state.open);

  const handlePrimary = React.useCallback(() => {
    track('Studio Journey Converted', { campaign, audience, synced });
    if (synced) {
      window.open(sectionUrl(section, campaign, projectId), '_blank');
    } else {
      // Close first: this can be another dialog, such as Export.
      onClose();
      open('move', campaign);
    }
  }, [audience, campaign, onClose, open, projectId, section, synced]);

  let label = openLabel;
  if (!synced) label = audience === 'anonymous' ? 'Start free in Studio' : 'Move this file to Studio';

  return (
    <Stack direction="row" justify="end" gap={3}>
      <Button variant="secondary" onClick={onClose}>{closeLabel}</Button>
      <Button variant="primary" onClick={handlePrimary} data-testid={`journey-cta-${campaign}`}>{label}</Button>
    </Stack>
  );
}

export function EmptyFile({ children }: { children: React.ReactNode }) {
  return (
    <Panel css={{ padding: '$6', textAlign: 'center' }}>
      <Intro>{children}</Intro>
    </Panel>
  );
}
