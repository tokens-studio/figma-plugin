// Studio prices in euros a month, from tokens.studio/pricing. `yearly` is the monthly price when billed yearly.
// Team is charged per editor with no plan fee. Organization is a plan fee with 5 editors included.
export const TEAM_PRICE_PER_EDITOR_EUR = { yearly: 39, monthly: 49 } as const;
export const ORGANIZATION_PRICE_EUR = { yearly: 499, monthly: 599 } as const;
