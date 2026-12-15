import React from 'react';
import {
  Label, Stack, TextInput, ToggleGroup,
} from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import Modal from '../Modal';
import { TokenTypes } from '@/constants/TokenTypes';
import { usePromoTokens } from '@/app/hooks/usePromoTokens';
import { toHex } from '@/utils/studioPromo/color';
import type { PromoToken } from '@/utils/studioPromo/types';
import { EmptyFile, Intro, JourneyActions } from './kit';

// The page below is a website, not plugin UI, so it has its own light and dark colours.
const Site = styled('div', {
  '--ink': '#17171a',
  '--soft': '#6a6a73',
  '--rule': '#e8e8ec',
  '--page': '#ffffff',
  '--side': '#f7f7f9',
  border: '1px solid $borderMuted',
  borderRadius: '$medium',
  overflow: 'hidden',
  color: 'var(--ink)',
  backgroundColor: 'var(--page)',
  variants: {
    dark: {
      true: {
        '--ink': '#f4f4f6', '--soft': '#a0a0ab', '--rule': '#2c2c33', '--page': '#131316', '--side': '#1a1a1f',
      },
    },
  },
});

const Columns = styled('div', { display: 'grid', gridTemplateColumns: '108px minmax(0, 1fr)', height: 280 });
const Nav = styled('nav', {
  display: 'flex', flexDirection: 'column', gap: 2, padding: '$4 $3', backgroundColor: 'var(--side)', borderRight: '1px solid var(--rule)',
});
const NavTitle = styled('strong', { fontSize: '$xsmall', padding: '0 $2 $3', overflowWrap: 'anywhere' });
const NavItem = styled('button', {
  all: 'unset',
  cursor: 'pointer',
  padding: '$2',
  borderRadius: '$small',
  fontSize: '$xsmall',
  color: 'var(--soft)',
  '&:focus-visible': { boxShadow: '0 0 0 2px $colors$focus' },
  variants: { active: { true: { color: 'var(--ink)', backgroundColor: 'var(--rule)' } } },
});
const Page = styled('div', { padding: '$5', overflowY: 'auto', overflowX: 'hidden' });
const PageTitle = styled('h3', {
  margin: '0 0 $4', fontSize: '22px', lineHeight: 1.2, fontWeight: 600, letterSpacing: '-0.01em',
});
const GroupTitle = styled('h4', { margin: '$4 0 $2', fontSize: '$xsmall', fontWeight: 500 });
const Palette = styled('div', { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(64px, 1fr))', gap: '$3' });
const Chip = styled('div', { height: 36, borderRadius: 6, boxShadow: 'inset 0 0 0 1px rgba(128, 128, 128, 0.25)' });
const Caption = styled('div', {
  marginTop: '$1', fontSize: '$xxsmall', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
});
const Detail = styled(Caption, { marginTop: 0, color: 'var(--soft)', fontFamily: '$mono' });
const Measure = styled('div', {
  display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 56px 96px', alignItems: 'center', gap: '$3', padding: '$2 0', borderBottom: '1px solid var(--rule)',
});
const Bar = styled('div', { height: 10, borderRadius: 2, backgroundColor: 'var(--ink)' });

const LENGTH_TYPES: string[] = [TokenTypes.SPACING, TokenTypes.SIZING, TokenTypes.DIMENSION];

const toPx = (value: unknown) => {
  const match = String(value).match(/^(-?\d*\.?\d+)(px|rem|em)?$/);
  if (!match) return null;
  return Number(match[1]) * (match[2] && match[2] !== 'px' ? 16 : 1);
};

type SectionId = 'colour' | 'spacing' | 'radius' | 'type';
const SECTION_NAMES: Record<SectionId, string> = {
  colour: 'Colour', spacing: 'Spacing', radius: 'Corners', type: 'Type sizes',
};

function groupColors(tokens: PromoToken[]) {
  const groups = new Map<string, PromoToken[]>();
  tokens.forEach((token) => {
    const group = token.name.split('.').slice(0, -1).join(' / ') || 'Base';
    groups.set(group, [...(groups.get(group) ?? []), token]);
  });
  return [...groups.entries()].slice(0, 12);
}

function NavButton({ id, active, onSelect }: { id: SectionId; active: boolean; onSelect: (id: SectionId) => void }) {
  const handleClick = React.useCallback(() => onSelect(id), [id, onSelect]);
  return <NavItem type="button" active={active} aria-current={active ? 'page' : undefined} onClick={handleClick}>{SECTION_NAMES[id]}</NavItem>;
}

function Sample({ section, token, size }: { section: SectionId; token: PromoToken; size: number }) {
  if (section === 'radius') return <Chip style={{ width: 48, borderRadius: Math.min(size, 18), backgroundColor: 'var(--rule)' }} />;
  if (section === 'type') return <span style={{ fontSize: Math.min(size, 32), lineHeight: 1.1 }} title={token.name}>Aa</span>;
  return <Bar style={{ width: Math.min(Math.max(size, 1), 96) }} />;
}

// A documentation site built from the file, to show what publishing docs in Studio gives.
export function DocsJourney({ onClose }: { onClose: () => void }) {
  const { tokens } = usePromoTokens();
  const [title, setTitle] = React.useState('Our design system');
  const [mode, setMode] = React.useState('light');
  const [picked, setPicked] = React.useState<SectionId | null>(null);

  const sections = React.useMemo(() => {
    const sized = (test: (token: PromoToken) => boolean) => tokens
      .filter((token) => !token.failedToResolve && test(token) && toPx(token.value) !== null)
      .sort((a, b) => toPx(a.value)! - toPx(b.value)!);
    const all: Record<SectionId, PromoToken[]> = {
      colour: tokens.filter((token) => token.type === TokenTypes.COLOR && toHex(token.value)),
      spacing: sized((token) => LENGTH_TYPES.includes(token.type)),
      radius: sized((token) => token.type === TokenTypes.BORDER_RADIUS),
      type: sized((token) => token.type === TokenTypes.FONT_SIZES),
    };
    return (Object.keys(all) as SectionId[]).filter((id) => all[id].length > 0).map((id) => ({ id, tokens: all[id] }));
  }, [tokens]);

  const current = sections.find((section) => section.id === picked) ?? sections[0];
  const handleTitle = React.useCallback((event: React.ChangeEvent<HTMLInputElement>) => setTitle(event.target.value), []);
  const handleMode = React.useCallback((next: string) => {
    if (next) setMode(next);
  }, []);

  return (
    <Modal
      size="large"
      isOpen
      showClose
      close={onClose}
      title="Publish your docs"
      stickyFooter
      footer={<JourneyActions campaign="docs" section="docs" openLabel="Open docs in Studio" onClose={onClose} />}
    >
      <Stack direction="column" gap={4}>
        <Intro>This is a page made from your tokens. In Studio you write around it, publish it as a site, and it stays up to date when a token changes.</Intro>
        {!current ? <EmptyFile>Add a colour or a spacing token and your docs page appears here.</EmptyFile> : (
          <>
            <Stack direction="row" gap={3} align="end" justify="between">
              <Stack direction="column" gap={2} css={{ flexGrow: 1 }}>
                <Label htmlFor="docs-title">Site name</Label>
                <TextInput id="docs-title" value={title} onChange={handleTitle} />
              </Stack>
              <ToggleGroup type="single" value={mode} onValueChange={handleMode}>
                <ToggleGroup.Item iconOnly={false} value="light">Light</ToggleGroup.Item>
                <ToggleGroup.Item iconOnly={false} value="dark">Dark</ToggleGroup.Item>
              </ToggleGroup>
            </Stack>
            <Site dark={mode === 'dark'} data-testid="docs-preview">
              <Columns>
                <Nav>
                  <NavTitle>{title || 'Untitled'}</NavTitle>
                  {sections.map((section) => (
                    <NavButton key={section.id} id={section.id} active={section.id === current.id} onSelect={setPicked} />
                  ))}
                </Nav>
                <Page className="content">
                  <PageTitle>{SECTION_NAMES[current.id]}</PageTitle>
                  {current.id === 'colour' ? groupColors(current.tokens).map(([group, colors]) => (
                    <section key={group}>
                      <GroupTitle>{group}</GroupTitle>
                      <Palette>
                        {colors.slice(0, 12).map((token) => (
                          <div key={token.name} title={token.name}>
                            <Chip style={{ backgroundColor: String(token.value) }} />
                            <Caption>{token.name.split('.').pop()}</Caption>
                            <Detail>{toHex(token.value)}</Detail>
                          </div>
                        ))}
                      </Palette>
                    </section>
                  )) : current.tokens.slice(0, 24).map((token) => (
                    <Measure key={token.name}>
                      <Caption css={{ marginTop: 0 }}>{token.name}</Caption>
                      <Detail>{String(token.value)}</Detail>
                      <Sample section={current.id} token={token} size={toPx(token.value)!} />
                    </Measure>
                  ))}
                </Page>
              </Columns>
            </Site>
          </>
        )}
      </Stack>
    </Modal>
  );
}
