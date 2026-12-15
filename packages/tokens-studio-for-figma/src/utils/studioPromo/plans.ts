// Copied from the live page, tokens.studio/pricing, on 15 December 2026. Change both together.
// Only the theme and export limits above Free are not on that page: they come from Studio's plan settings.
export type PlanId = 'free' | 'team' | 'organization';
export type Billing = 'yearly' | 'monthly';
export type Need = 'plugin' | 'projects' | 'unlimited' | 'support' | 'sso';

export type Plan = {
  id: PlanId;
  name: string;
  audience: string;
  color: string;
  ink: string;
  products: string[];
  // Euros a month: the plan with its included editors, and each editor after those.
  price: Record<Billing, { base: number; extraEditor: number }>;
  includedEditors: number;
  highlights: string[];
  action: string;
};

// The most editors Team can have.
export const MAX_EDITORS = 150;

const PLUGIN = 'Figma plugin';
const PLATFORM = 'Studio platform';

export const PLANS: Plan[] = [
  {
    id: 'free',
    name: 'Free',
    audience: 'One project and one editor to try Studio',
    color: '#e6e9e8',
    ink: '#0c0f0f',
    products: [PLATFORM],
    price: { yearly: { base: 0, extraEditor: 0 }, monthly: { base: 0, extraEditor: 0 } },
    includedEditors: 1,
    highlights: ['1 editor seat', 'Unlimited viewer seats', '1 project with 1 active branch', '1 theme group with 2 theme options', '1 export configuration'],
    action: 'Start free',
  },
  {
    id: 'team',
    name: 'Team',
    audience: 'Builders and small teams',
    color: '#ff709c',
    ink: '#2f0210',
    products: [PLUGIN, PLATFORM],
    price: { yearly: { base: 39, extraEditor: 39 }, monthly: { base: 49, extraEditor: 49 } },
    includedEditors: 1,
    highlights: ['1 editor seat included', 'Unlimited viewer seats', 'All paid Figma plugin features', '5 projects', '5 active branches per project', '1 GB of assets', 'Direct support over Chat or Slack'],
    action: 'Start with Team',
  },
  {
    id: 'organization',
    name: 'Organization',
    audience: 'Scale your design system',
    color: '#a499ff',
    ink: '#08022f',
    products: [PLUGIN, PLATFORM],
    price: { yearly: { base: 499, extraEditor: 49 }, monthly: { base: 599, extraEditor: 59 } },
    includedEditors: 5,
    highlights: ['Everything from Team', '5 editor seats included', 'Unlimited projects and branches', 'Unlimited history', '10 GB of assets', 'Onboarding and priority support', 'SSO and directory sync as add-ons'],
    action: 'Start with Organization',
  },
];

export const NEEDS: { id: Need; label: string; reason: string; plans: PlanId[] }[] = [
  {
    id: 'plugin', label: 'Paid plugin features', reason: 'the paid plugin features', plans: ['team', 'organization'],
  },
  {
    id: 'projects', label: 'Several projects', reason: 'several projects', plans: ['team', 'organization'],
  },
  {
    id: 'unlimited', label: 'More than 5 projects', reason: 'more than 5 projects', plans: ['organization'],
  },
  {
    id: 'support', label: 'Priority support', reason: 'priority support', plans: ['organization'],
  },
  {
    id: 'sso', label: 'SSO', reason: 'SSO', plans: ['organization'],
  },
];

export const COMPARISON: { label: string; values: Record<PlanId, string | boolean> }[] = [
  { label: 'Viewer seats', values: { free: 'Unlimited', team: 'Unlimited', organization: 'Unlimited' } },
  { label: 'Projects', values: { free: '1', team: '5', organization: 'Unlimited' } },
  { label: 'Active branches per project', values: { free: '1', team: '5', organization: 'Unlimited' } },
  { label: 'Theme groups', values: { free: '1, with 2 options', team: 'Unlimited', organization: 'Unlimited' } },
  { label: 'Export configurations', values: { free: '1', team: 'Unlimited', organization: 'Unlimited' } },
  { label: 'Paid Figma plugin features', values: { free: false, team: true, organization: true } },
  { label: 'SSO and directory sync', values: { free: false, team: false, organization: 'Add-on' } },
];

export type Situation = {
  editors: number;
  needs: Need[];
  // From the open file.
  themeGroups: number;
  mostThemesInGroup: number;
};

const joinReasons = (reasons: string[]) => (reasons.length < 2
  ? reasons.join('')
  : `${reasons.slice(0, -1).join(', ')} and ${reasons[reasons.length - 1]}`);

// The smallest plan that covers everything, and what in this situation rules out the ones below it.
export function findPlan({
  editors, needs, themeGroups, mostThemesInGroup,
}: Situation): { plan: PlanId; reason: string } {
  const outgrowsFreeThemes = themeGroups > 1 || mostThemesInGroup > 2;
  const limits: { plans: PlanId[]; reason: string }[] = [];
  const paid: PlanId[] = ['team', 'organization'];
  if (editors > 1) limits.push({ plans: paid, reason: `${editors} editors` });
  if (outgrowsFreeThemes) {
    limits.push({
      plans: paid,
      reason: themeGroups > 1 ? `the ${themeGroups} theme groups in this file` : `the ${mostThemesInGroup} themes in this file`,
    });
  }
  NEEDS.filter((need) => needs.includes(need.id)).forEach((need) => limits.push(need));

  const fit = PLANS.find((plan) => limits.every((limit) => limit.plans.includes(plan.id))) ?? PLANS[PLANS.length - 1];
  return {
    plan: fit.id,
    reason: limits.length
      ? `${fit.name} covers ${joinReasons(limits.map((limit) => limit.reason))}.`
      : 'Free is enough for one editor and this file.',
  };
}

export function getMonthlyPrice(plan: Plan, editors: number, billing: Billing): { total: number; note: string } {
  const { base, extraEditor } = plan.price[billing];
  if (plan.id === 'free') return { total: 0, note: 'for one editor' };
  const extra = Math.max(0, editors - plan.includedEditors);
  const included = plan.includedEditors === 1 ? '1 editor included' : `${plan.includedEditors} editors included`;
  return {
    total: base + extra * extraEditor,
    note: extra === 0 ? included : `${included}, ${extra} more at €${extraEditor}`,
  };
}
