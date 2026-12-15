import React from 'react';
import {
  Button, Heading, Stack, ToggleGroup,
} from '@tokens-studio/ui';
import { ArrowRight, OpenNewWindow } from 'iconoir-react';
import { useSelector } from 'react-redux';
import { styled } from '@/stitches.config';
import { storageTypeSelector } from '@/selectors';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { track } from '@/utils/analytics';
import { usePromoTokens } from '@/app/hooks/usePromoTokens';
import { useStudioAudience } from '@/app/hooks/useStudioAudience';
import {
  Audience, HubView, JourneyId, useStudioPromoStore,
} from '@/app/store/useStudioPromoStore';
import { tokensToCode } from '@/utils/studioPromo/tokensToCode';
import { questionText, suggestQuestions } from '@/utils/studioPromo/askTokens';
import { buildSystemCard, sortColors } from '@/utils/studioPromo/systemCard';
import { sectionUrl, StudioSection } from './studioLinks';
import { PLANS } from '@/utils/studioPromo/plans';
import { StudioPlans } from './StudioPlans';
import { ScoreRing } from './CheckupJourney';
import { Fine, Mono, Swatch } from './kit';

const Scroll = styled('div', { flexGrow: 1, overflowY: 'auto', height: '100%' });
const Content = styled('div', {
  display: 'flex', flexDirection: 'column', gap: '$6', padding: '$5', maxWidth: 760, margin: '0 auto',
});

// The one loud surface in the plugin. Brand pink with dark ink, in light and dark mode.
const Hero = styled('section', {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) 148px',
  minHeight: 208,
  borderRadius: '$medium',
  overflow: 'hidden',
  backgroundColor: '#ff709c',
  color: '#2f0210',
});

const HeroText = styled('div', {
  display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-start', gap: '$4', padding: '$6 $5',
});

const HeroTitle = styled('h2', {
  margin: 0, fontSize: '26px', lineHeight: 1.1, fontWeight: 600, letterSpacing: '-0.02em', textWrap: 'balance',
});

const HeroBody = styled('p', { margin: 0, fontSize: '$small', lineHeight: 1.5 });

const HeroButton = styled('button', {
  all: 'unset',
  boxSizing: 'border-box',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '$2',
  height: '$controlMedium',
  padding: '0 $4',
  borderRadius: '$medium',
  backgroundColor: '#2f0210',
  color: '#ffffff',
  fontSize: '$small',
  fontWeight: '$sansBold',
  '&:hover': { backgroundColor: '#4d0a20' },
  '&:focus-visible': { boxShadow: '0 0 0 2px #ffffff' },
});

const Mosaic = styled('div', { display: 'grid', height: '100%' });

const Grid = styled('div', {
  display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '$3',
});

const Card = styled('button', {
  all: 'unset',
  boxSizing: 'border-box',
  cursor: 'pointer',
  display: 'flex',
  flexDirection: 'column',
  borderRadius: '$medium',
  border: '1px solid $borderSubtle',
  overflow: 'hidden',
  color: '$fgDefault',
  '&:hover': { borderColor: '$borderDefault' },
  '&:focus-visible': { boxShadow: '0 0 0 2px $colors$focus' },
});

const PlansTeaser = styled(Card, { flexShrink: 0 });
const TeaserBands = styled('div', { display: 'grid', gridTemplateColumns: '1fr 1.6fr 2.4fr', height: 56 });

const Stage = styled('div', {
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  height: 104,
  padding: '0 $4',
  overflow: 'hidden',
  backgroundColor: '$bgSubtle',
  fontSize: '$xsmall',
});

const CardText = styled('div', {
  display: 'flex', flexDirection: 'column', gap: '$2', padding: '$4',
});

const CodeLineText = styled('div', {
  fontFamily: '$mono', lineHeight: 1.7, whiteSpace: 'pre', color: '$fgMuted',
});

const Bubble = styled('div', {
  padding: '$3', borderRadius: '$medium', backgroundColor: '$accentBg', lineHeight: 1.45, overflowWrap: 'anywhere',
});

const DoorList = styled('div', { borderTop: '1px solid $borderSubtle' });
const Door = styled('a', {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) 16px',
  alignItems: 'center',
  gap: '$4',
  padding: '$4 $1',
  color: '$fgDefault',
  textDecoration: 'none',
  borderBottom: '1px solid $borderSubtle',
  '& svg': { color: '$fgSubtle' },
  '&:hover svg, &:focus-visible svg': { color: '$fgDefault' },
});

const DOORS: { section: StudioSection; title: string; detail: string }[] = [
  { section: 'branches', title: 'Try a change on a branch', detail: 'Main stays as it was until you merge, and you see every difference first.' },
  { section: 'releases', title: 'Release a version', detail: 'A fixed snapshot with its changes listed. A release can start your CI.' },
  { section: 'activity', title: 'See who changed what', detail: 'Every change is recorded with a name and where it came from.' },
];

// `count` items taken evenly across the list.
function spread(list: string[], count: number) {
  return list.length <= count ? list : Array.from({ length: count }, (_, i) => list[Math.floor((i * list.length) / count)]);
}

function JourneyCard({
  id, title, detail, children,
}: { id: JourneyId; title: string; detail: string; children: React.ReactNode }) {
  const open = useStudioPromoStore((state) => state.open);
  const handleClick = React.useCallback(() => open(id, 'hub'), [id, open]);
  return (
    <Card type="button" onClick={handleClick} data-testid={`hub-${id}`}>
      <Stage aria-hidden>{children}</Stage>
      <CardText>
        <Heading size="small">{title}</Heading>
        <Fine>{detail}</Fine>
      </CardText>
    </Card>
  );
}

function StudioDoorRow({ door, projectId }: { door: typeof DOORS[number]; projectId?: string }) {
  const handleClick = React.useCallback(() => track('Studio Door Clicked', { campaign: `hub-${door.section}` }), [door.section]);
  return (
    <Door href={sectionUrl(door.section, `hub-${door.section}`, projectId)} target="_blank" rel="noreferrer" onClick={handleClick}>
      <Stack direction="column" gap={1}>
        <Heading size="small">{door.title}</Heading>
        <Fine>{door.detail}</Fine>
      </Stack>
      <OpenNewWindow aria-label="Opens in your browser" />
    </Door>
  );
}

function ColorMosaic({ colors }: { colors: string[] }) {
  const columns = colors.length > 12 ? 4 : 2;
  const rows = Math.max(1, Math.min(9, Math.ceil(colors.length / columns)));
  const cells = Math.min(colors.length, columns * rows);
  return (
    <Mosaic aria-hidden style={{ gridTemplateColumns: `repeat(${columns}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}>
      {spread(colors, cells).map((color) => <div key={color} style={{ backgroundColor: color }} />)}
    </Mosaic>
  );
}

type HeroCopy = { title: string; body: string; action: string };

function heroCopy(audience: Audience, synced: boolean, count: number, localOnly: boolean): HeroCopy {
  if (synced) {
    return {
      title: 'Your project is ready for more',
      body: 'Your tokens are already in Studio. Turn them into code, docs and answers for your AI tools.',
      action: 'Open project',
    };
  }
  if (audience === 'anonymous') {
    let title = 'Design tokens for everything you build';
    // Someone who syncs to Git already uses them elsewhere.
    if (count) title = localOnly ? `${count} tokens. So far, only Figma can use them.` : `${count} tokens, ready for more than a repository.`;
    return {
      title,
      body: 'Studio gives your code, docs and AI tools the same tokens. It’s free for one project.',
      action: 'Start free',
    };
  }
  return {
    title: 'Bring this file into your project',
    body: 'You have a Studio account. Sync this file, and your code, docs and AI tools read the same tokens.',
    action: 'Move this file',
  };
}

function Explore() {
  const { tokens, setCount, themeCount } = usePromoTokens();
  const { audience, synced, projectId } = useStudioAudience();
  const storageType = useSelector(storageTypeSelector);
  const open = useStudioPromoStore((state) => state.open);
  const setHubView = useStudioPromoStore((state) => state.setHubView);
  const lastScore = useStudioPromoStore((state) => state.lastScore);

  const card = React.useMemo(() => buildSystemCard(tokens, setCount, themeCount), [tokens, setCount, themeCount]);
  const colors = React.useMemo(() => sortColors(card.colors), [card.colors]);
  const code = React.useMemo(() => tokensToCode(tokens, 'css', 4).lines.slice(1, 5), [tokens]);
  const question = React.useMemo(() => suggestQuestions(tokens)[0], [tokens]);
  const copy = heroCopy(audience, synced, tokens.length, storageType.provider === StorageProviderType.LOCAL);

  const handleHero = React.useCallback(() => {
    if (synced) {
      track('Studio Door Clicked', { campaign: 'hub-hero' });
      window.open(sectionUrl('tokens', 'hub-hero', projectId), '_blank');
    } else open('move', 'hub-hero');
  }, [open, projectId, synced]);
  const handlePlans = React.useCallback(() => setHubView('plans'), [setHubView]);
  const handleCard = React.useCallback(() => open('card', 'hub'), [open]);

  return (
    <>
      <Hero css={colors.length < 2 ? { gridTemplateColumns: '1fr' } : undefined}>
        <HeroText>
          <HeroTitle>{copy.title}</HeroTitle>
          <HeroBody>{copy.body}</HeroBody>
          <HeroButton type="button" onClick={handleHero} data-testid="hub-hero">
            {copy.action}
            <ArrowRight />
          </HeroButton>
        </HeroText>
        {colors.length >= 2 && <ColorMosaic colors={colors} />}
      </Hero>

      <Stack direction="column" gap={4}>
        <Heading size="medium">Try it on this file</Heading>
        <Grid>
          <JourneyCard id="code" title="See your tokens as code" detail="CSS, Swift, Kotlin, Flutter and more.">
            {code.length ? code.map((line) => (
              <CodeLineText key={line.text}>
                {line.text.trim()}
              </CodeLineText>
            )) : <CodeLineText>--color-brand: #ff709c;</CodeLineText>}
          </JourneyCard>
          <JourneyCard id="ask" title="Ask about your tokens" detail="The way Claude or Cursor can, once connected.">
            <Bubble>{question ? questionText(question) : 'Which token should I use for a button?'}</Bubble>
          </JourneyCard>
          <JourneyCard id="docs" title="Preview your docs site" detail="A page made from your colours, spacing and type.">
            <Stack direction="row" gap={2} css={{ flexWrap: 'wrap' }}>
              {spread(colors.length ? colors : ['#ff709c', '#a499ff', '#91eb4c'], 12).map((color) => (
                <Swatch key={color} css={{ width: 24, height: 24, borderRadius: 6 }} style={{ backgroundColor: color }} />
              ))}
            </Stack>
          </JourneyCard>
          <JourneyCard id="checkup" title="Give your tokens a checkup" detail="Broken references, repeated colours and naming.">
            <Stack direction="row" gap={4} align="center">
              {lastScore === null ? <Mono css={{ fontSize: '28px' }}>?/100</Mono> : <ScoreRing score={lastScore} size={72} />}
              <Fine>{lastScore === null ? 'Takes a second' : 'Your last score'}</Fine>
            </Stack>
          </JourneyCard>
        </Grid>
      </Stack>

      {tokens.length > 0 && (
      <Stack direction="row" justify="between" align="center" gap={4} css={{ flexWrap: 'wrap' }}>
        <Stack direction="column" gap={1}>
          <Heading size="medium">{`Your system is ${card.archetype.replace('The', 'a').replace(/^a (?=[AEIOU])/, 'an ')}`}</Heading>
          <Fine>{card.line}</Fine>
        </Stack>
        <Button variant="secondary" onClick={handleCard} data-testid="hub-card">Make a card to share</Button>
      </Stack>
      )}

      <Stack direction="column" gap={4}>
        <Heading size="medium">With your team, in Studio</Heading>
        <DoorList>
          {DOORS.map((door) => <StudioDoorRow key={door.section} door={door} projectId={projectId} />)}
        </DoorList>
      </Stack>

      <PlansTeaser type="button" onClick={handlePlans} data-testid="hub-plans">
        <TeaserBands aria-hidden>
          {PLANS.map((plan) => <div key={plan.id} style={{ backgroundColor: plan.color }} />)}
        </TeaserBands>
        <Stack direction="row" justify="between" align="center" gap={4} css={{ padding: '$4' }}>
          <Stack direction="column" gap={1}>
            <Heading size="small">Find the plan that fits</Heading>
            <Fine>{audience === 'free' ? 'You’re on Free. See what Team and Organization add.' : 'From free for one person to a whole company.'}</Fine>
          </Stack>
          <ArrowRight />
        </Stack>
      </PlansTeaser>
    </>
  );
}

export default function StudioHub() {
  const view = useStudioPromoStore((state) => state.hubView);
  const setView = useStudioPromoStore((state) => state.setHubView);
  const preferredPlan = useStudioPromoStore((state) => state.preferredPlan);
  const scroll = React.useRef<HTMLDivElement>(null);
  const handleView = React.useCallback((next: HubView) => {
    if (next) setView(next);
  }, [setView]);

  React.useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0;
  }, [view]);

  return (
    <Scroll ref={scroll} className="content" data-testid="studio-hub">
      <Content>
        <div>
          <ToggleGroup type="single" value={view} onValueChange={handleView}>
            <ToggleGroup.Item iconOnly={false} value="explore">Explore</ToggleGroup.Item>
            <ToggleGroup.Item iconOnly={false} value="plans" data-testid="hub-view-plans">Plans</ToggleGroup.Item>
          </ToggleGroup>
        </div>
        {view === 'plans' ? <StudioPlans key={preferredPlan} /> : <Explore />}
      </Content>
    </Scroll>
  );
}
