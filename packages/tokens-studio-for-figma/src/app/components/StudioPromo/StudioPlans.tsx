import React from 'react';
import {
  Button, Heading, IconButton, Stack, ToggleGroup,
} from '@tokens-studio/ui';
import {
  ArrowRight, Check, Minus, Plus,
} from 'iconoir-react';
import { useSelector } from 'react-redux';
import { styled } from '@/stitches.config';
import { themesListSelector } from '@/selectors';
import { TOKENS_STUDIO_APP_URL } from '@/constants/TokensStudio';
import { track } from '@/utils/analytics';
import { useAuthStore } from '@/app/store/useAuthStore';
import { useFileActivityStore } from '@/app/store/useFileActivityStore';
import { useStudioAudience } from '@/app/hooks/useStudioAudience';
import { Audience, useStudioPromoStore } from '@/app/store/useStudioPromoStore';
import {
  Billing, COMPARISON, findPlan, getMonthlyPrice, MAX_EDITORS, Need, NEEDS, Plan, PlanId, PLANS,
} from '@/utils/studioPromo/plans';
import { contactUrl, pricingUrl } from './studioLinks';
import { Fine, Rise } from './kit';

const PLAN_OF: Record<Audience, PlanId | null> = {
  anonymous: null, free: 'free', team: 'team', organization: 'organization',
};
const rank = (id: PlanId | null) => PLANS.findIndex((plan) => plan.id === id);

const Finder = styled('div', {
  display: 'grid', gridTemplateColumns: 'max-content minmax(0, 1fr)', alignItems: 'center', gap: '$4 $5', fontSize: '$small',
});

const Chips = styled('div', { display: 'flex', flexWrap: 'wrap', gap: '$2' });
const Chip = styled('button', {
  all: 'unset',
  boxSizing: 'border-box',
  cursor: 'pointer',
  padding: '$2 $3',
  borderRadius: '$full',
  border: '1px solid $borderMuted',
  fontSize: '$xsmall',
  '&:hover': { borderColor: '$borderDefault' },
  '&:focus-visible': { boxShadow: '0 0 0 2px $colors$focus' },
  variants: { on: { true: { borderColor: '$accentEmphasis', backgroundColor: '$accentBg' } } },
});

const Count = styled('output', { minWidth: 24, textAlign: 'center', fontVariantNumeric: 'tabular-nums' });

const Bands = styled('div', { display: 'flex', gap: '$2', height: 448 });

const Band = styled('div', {
  position: 'relative',
  flex: '0 0 56px',
  minWidth: 0,
  borderRadius: '$medium',
  overflow: 'hidden',
  '@media (prefers-reduced-motion: no-preference)': { transition: 'flex-grow 420ms cubic-bezier(0.2, 0.8, 0.2, 1)' },
  variants: { open: { true: { flexGrow: 1 } } },
});

// A closed plan: its name up the side, like the spine of a book.
const Spine = styled('button', {
  all: 'unset',
  boxSizing: 'border-box',
  cursor: 'pointer',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'space-between',
  width: '100%',
  height: '100%',
  padding: '$4 0',
  color: 'inherit',
  '&:hover': { backgroundColor: 'rgba(255, 255, 255, 0.16)' },
  '&:focus-visible': { boxShadow: 'inset 0 0 0 3px currentColor' },
});
const SpineName = styled('span', {
  writingMode: 'vertical-rl', transform: 'rotate(180deg)', fontSize: '20px', fontWeight: 600, letterSpacing: '-0.01em', whiteSpace: 'nowrap',
});

const Open = styled('div', {
  display: 'flex', flexDirection: 'column', height: '100%', minWidth: 300, padding: '$5',
});
const PlanName = styled('h3', {
  margin: 0, fontSize: '20px', fontWeight: 600, letterSpacing: '-0.01em',
});
const Small = styled('span', { fontSize: '$xsmall', lineHeight: 1.45 });
const Price = styled('div', {
  marginTop: '$5', fontSize: '52px', lineHeight: 1, fontWeight: 600, letterSpacing: '-0.04em', fontVariantNumeric: 'tabular-nums',
});
const Highlights = styled('ul', {
  flexGrow: 1, display: 'flex', flexDirection: 'column', gap: '$2', margin: '$4 0 0', padding: 0, listStyle: 'none', fontSize: '$small',
});
const Highlight = styled('li', { display: 'flex', alignItems: 'center', gap: '$2' });

const Products = styled('div', { display: 'flex', gap: '$2', marginTop: '$4' });
const Product = styled('span', {
  padding: '$1 $3', borderRadius: '$full', border: '1px solid currentColor', fontSize: '$xxsmall', fontWeight: '$sansBold', whiteSpace: 'nowrap',
});

const Tag = styled('span', {
  padding: '$1 $3', borderRadius: '$full', fontSize: '$xxsmall', fontWeight: '$sansBold', whiteSpace: 'nowrap',
});

// Solid in the plan's ink, so the action belongs to the plan it sits on.
const Action = styled('button', {
  all: 'unset',
  boxSizing: 'border-box',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '$2',
  height: '$controlLarge',
  borderRadius: '$medium',
  fontSize: '$small',
  fontWeight: '$sansBold',
  '&:hover': { opacity: 0.88 },
  '&:focus-visible': { boxShadow: '0 0 0 3px rgba(255, 255, 255, 0.8)' },
});

const Enterprise = styled('div', {
  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '$4', padding: '$4', borderRadius: '$medium', border: '1px solid $borderMuted',
});

const TableScroll = styled('div', { overflowX: 'auto' });
const Table = styled('table', {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: '$xsmall',
  textAlign: 'left',
  'th, td': { padding: '$3 $2', fontWeight: 'normal', borderBottom: '1px solid $borderSubtle' },
  'tbody th': { color: '$fgMuted' },
  'tr > :first-child': { paddingLeft: 0 },
  'thead th': { fontWeight: '$sansBold' },
  '.selected': { backgroundColor: '$bgSubtle' },
});

function NeedChip({ need, on, onToggle }: { need: typeof NEEDS[number]; on: boolean; onToggle: (id: Need) => void }) {
  const handleClick = React.useCallback(() => onToggle(need.id), [need.id, onToggle]);
  return <Chip type="button" on={on} aria-pressed={on} onClick={handleClick} data-testid={`need-${need.id}`}>{need.label}</Chip>;
}

type BandProps = {
  plan: Plan;
  open: boolean;
  fits: boolean;
  current: PlanId | null;
  editors: number;
  billing: Billing;
  onSelect: (id: PlanId) => void;
  onChoose: (id: PlanId) => void;
};

function PlanBand({
  plan, open, fits, current, editors, billing, onSelect, onChoose,
}: BandProps) {
  const handleSelect = React.useCallback(() => onSelect(plan.id), [onSelect, plan.id]);
  const handleChoose = React.useCallback(() => onChoose(plan.id), [onChoose, plan.id]);
  const price = getMonthlyPrice(plan, editors, billing);
  const isCurrent = plan.id === current;
  const isBelow = rank(plan.id) < rank(current);
  const inverse = { backgroundColor: plan.ink, color: plan.color };

  let { action } = plan;
  if (isCurrent) action = 'Manage your plan';

  return (
    <Band open={open} style={{ backgroundColor: plan.color, color: plan.ink }} data-testid={`plan-${plan.id}`}>
      {!open ? (
        <Spine type="button" onClick={handleSelect} aria-expanded={false} aria-label={`Show ${plan.name}${fits ? ', fits you' : ''}`}>
          {fits || isCurrent ? <Check aria-hidden /> : <span />}
          <SpineName>{plan.name}</SpineName>
        </Spine>
      ) : (
        <Open>
          <Stack direction="row" justify="between" align="center" gap={2}>
            <PlanName>{plan.name}</PlanName>
            {(fits || isCurrent) && <Tag style={inverse}>{isCurrent ? 'Your plan' : 'Fits you'}</Tag>}
          </Stack>
          <Small>{plan.audience}</Small>
          <Price data-testid="plan-price">{`€${price.total.toLocaleString('en-US')}`}</Price>
          <Small css={{ marginTop: '$2' }}>{plan.id === 'free' ? `per month ${price.note}` : `per month, billed ${billing === 'yearly' ? 'annually' : 'monthly'}. ${price.note}`}</Small>
          <Products>
            {plan.products.map((product) => <Product key={product}>{product}</Product>)}
          </Products>
          <Highlights>
            {plan.highlights.map((item) => (
              <Highlight key={item}>
                <Check aria-hidden />
                {item}
              </Highlight>
            ))}
          </Highlights>
          {isBelow ? <Small>Your plan already covers this.</Small> : (
            <Action type="button" style={inverse} onClick={handleChoose} data-testid="plan-action">
              {action}
              <ArrowRight aria-hidden />
            </Action>
          )}
        </Open>
      )}
    </Band>
  );
}

function Cell({ value, selected }: { value: string | boolean; selected: boolean }) {
  let content: React.ReactNode = value;
  if (value === true) content = <Check aria-label="Yes" />;
  else if (value === false) content = '–';
  return <td className={selected ? 'selected' : undefined}>{content}</td>;
}

// Plans as a finder: say who you are, and the plan that fits opens up.
export function StudioPlans() {
  const themes = useSelector(themesListSelector);
  const { audience } = useStudioAudience();
  const activeOrganization = useAuthStore((state) => state.activeOrganization);
  const simulated = useStudioPromoStore((state) => state.audienceOverride !== null);
  const openJourney = useStudioPromoStore((state) => state.open);
  const preferred = useStudioPromoStore((state) => state.preferredPlan);
  const current = PLAN_OF[audience];

  // Starts from the people who edited tokens in this file lately, until this person says otherwise.
  const activity = useFileActivityStore((state) => state.activity);
  const loadActivity = useFileActivityStore((state) => state.load);
  React.useEffect(() => {
    loadActivity();
  }, [loadActivity]);
  const foundEditors = Math.max(1, activity?.editors.length ?? 1);
  const [chosenEditors, setChosenEditors] = React.useState<number | null>(null);
  const editors = chosenEditors ?? foundEditors;
  const [needs, setNeeds] = React.useState<Need[]>([]);
  const [billing, setBilling] = React.useState<Billing>('yearly');
  const [picked, setPicked] = React.useState<PlanId | null>(preferred);

  const groups = React.useMemo(() => {
    const counts = new Map<string, number>();
    themes.forEach((theme) => counts.set(theme.group ?? '', (counts.get(theme.group ?? '') ?? 0) + 1));
    return [...counts.values()];
  }, [themes]);
  const fit = React.useMemo(() => findPlan({
    editors, needs, themeGroups: groups.length, mostThemesInGroup: Math.max(0, ...groups),
  }), [editors, groups, needs]);
  const selected = picked ?? fit.plan;

  // A new answer opens the plan that fits it, whatever was opened by hand before.
  const changeEditors = React.useCallback((by: number) => {
    setChosenEditors((count) => Math.min(MAX_EDITORS, Math.max(1, (count ?? foundEditors) + by)));
    setPicked(null);
  }, [foundEditors]);
  const handleFewer = React.useCallback(() => changeEditors(-1), [changeEditors]);
  const handleMore = React.useCallback(() => changeEditors(1), [changeEditors]);
  const handleNeed = React.useCallback((id: Need) => {
    setNeeds((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]));
    setPicked(null);
  }, []);
  const handleBilling = React.useCallback((next: Billing) => {
    if (next) setBilling(next);
  }, []);
  const handleSelect = React.useCallback((id: PlanId) => {
    track('Studio Plan Opened', { plan: id });
    setPicked(id);
  }, []);
  const handleChoose = React.useCallback((id: PlanId) => {
    track('Studio Plan Chosen', { plan: id, editors, billing });
    if (id === 'free' && audience === 'anonymous') openJourney('move', 'plans');
    else if (activeOrganization && !simulated) window.open(`https://${TOKENS_STUDIO_APP_URL}/organizations/${activeOrganization.id}/subscription`, '_blank');
    else window.open(pricingUrl(`plans-${id}`), '_blank');
  }, [activeOrganization, audience, billing, editors, openJourney, simulated]);
  const handleContact = React.useCallback(() => {
    track('Studio Plan Chosen', { plan: 'enterprise' });
    window.open(contactUrl('plans'), '_blank');
  }, []);
  const handleAllPlans = React.useCallback(() => window.open(pricingUrl('plans'), '_blank'), []);

  return (
    <Rise>
      <Stack direction="column" gap={6} data-testid="studio-plans">
        <Finder>
          <Heading size="small">How many editors?</Heading>
          <Stack direction="row" justify="between" align="center" gap={3}>
            <Stack direction="row" align="center" gap={2}>
              <IconButton size="small" variant="secondary" icon={<Minus />} onClick={handleFewer} disabled={editors === 1} tooltip="Fewer" aria-label="Fewer editors" />
              <Count aria-live="polite" data-testid="editor-count">{editors}</Count>
              <IconButton size="small" variant="secondary" icon={<Plus />} onClick={handleMore} disabled={editors === MAX_EDITORS} tooltip="More" aria-label="More editors" />
              <Fine>{editors === 1 ? 'person edits tokens' : 'people edit tokens'}</Fine>
            </Stack>
            <ToggleGroup size="small" type="single" value={billing} onValueChange={handleBilling}>
              <ToggleGroup.Item iconOnly={false} value="yearly">Billed yearly</ToggleGroup.Item>
              <ToggleGroup.Item iconOnly={false} value="monthly">Monthly</ToggleGroup.Item>
            </ToggleGroup>
          </Stack>
          <Heading size="small">What do you need?</Heading>
          <Chips>
            {NEEDS.map((need) => <NeedChip key={need.id} need={need} on={needs.includes(need.id)} onToggle={handleNeed} />)}
          </Chips>
        </Finder>

        <Stack direction="column" gap={3}>
          <Bands>
            {PLANS.map((plan) => (
              <PlanBand
                key={plan.id}
                plan={plan}
                open={plan.id === selected}
                fits={plan.id === fit.plan}
                current={current}
                editors={editors}
                billing={billing}
                onSelect={handleSelect}
                onChoose={handleChoose}
              />
            ))}
          </Bands>
          <Fine aria-live="polite" data-testid="plan-reason">{`${fit.reason}${chosenEditors === null && foundEditors > 1 ? ' That’s you and everyone who edited tokens here in the last 30 days.' : ''} Viewers are free on every plan.`}</Fine>
        </Stack>

        <Enterprise data-testid="plan-enterprise">
          <div>
            <Heading size="small">Tailored to your enterprise needs</Heading>
            <Small>Custom setups for security, compliance and scale.</Small>
          </div>
          <Button variant="secondary" onClick={handleContact} css={{ flexShrink: 0 }}>Contact sales</Button>
        </Enterprise>

        <Stack direction="column" gap={3}>
          <Heading size="medium">Side by side</Heading>
          <TableScroll className="content">
            <Table>
              <thead>
                <tr>
                  <th scope="col">Limits</th>
                  {PLANS.map((plan) => (
                    <th key={plan.id} scope="col" className={plan.id === selected ? 'selected' : undefined} style={{ borderBottom: `3px solid ${plan.color}` }}>{plan.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Editor seats included</th>
                  {PLANS.map((plan) => <Cell key={plan.id} value={String(plan.includedEditors)} selected={plan.id === selected} />)}
                </tr>
                <tr>
                  <th scope="row">Extra editor, per month</th>
                  {PLANS.map((plan) => <Cell key={plan.id} value={plan.id === 'free' ? false : `€${plan.price[billing].extraEditor}`} selected={plan.id === selected} />)}
                </tr>
                {COMPARISON.map((row) => (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    {PLANS.map((plan) => <Cell key={plan.id} value={row.values[plan.id]} selected={plan.id === selected} />)}
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableScroll>
          <Stack direction="row" justify="end">
            <Button size="small" variant="invisible" onClick={handleAllPlans}>See the full comparison</Button>
          </Stack>
        </Stack>
      </Stack>
    </Rise>
  );
}
