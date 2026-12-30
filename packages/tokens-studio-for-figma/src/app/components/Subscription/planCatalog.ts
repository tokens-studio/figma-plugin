import { useEffect, useState } from 'react';
import { OAuthService } from '@/app/services/OAuthService';
import { TOKENS_STUDIO_APP_URL } from '@/constants/TokensStudio';
import type { BillingCycle, PlanTier } from './plans';

// Studio's public plan catalog, the one its own pricing cards read. It lists the paid plans only.
export const PLAN_CATALOG_URL = `${OAuthService.getApiBaseUrl(TOKENS_STUDIO_APP_URL)}/api/v1/stripe/plans?plan_type=regular`;

// Catalog ids of the plans the plugin shows. Legacy plans such as Essential are left out.
const CATALOG_ID_TO_TIER: Record<string, PlanTier> = {
  team: 'team',
  organisation: 'organization',
};

type PlanCatalogResponse = {
  data?: Array<{
    id: string;
    attributes: {
      description?: string | null;
      description_long?: string | null;
      price?: number | null;
      // A year's price, not a month's
      price_annual?: number | null;
      seats_use_base_price?: boolean;
      currency?: string | null;
    };
  }>;
};

export type CatalogPlan = {
  description: string;
  currency: string;
  // Price a month. `yearly` is the monthly price when billed yearly.
  price: Record<BillingCycle, number>;
  // Every editor costs `price`, instead of a plan fee with editors included.
  pricedPerEditor: boolean;
};

export type PlanCatalog = Partial<Record<PlanTier, CatalogPlan>>;

export function parsePlanCatalog(response: PlanCatalogResponse): PlanCatalog {
  if (!Array.isArray(response?.data)) throw new Error('Invalid plan catalog');

  return response.data.reduce<PlanCatalog>((catalog, { id, attributes }) => {
    const tier = CATALOG_ID_TO_TIER[id];
    if (!tier || !attributes.price || !attributes.price_annual) return catalog;
    return {
      ...catalog,
      [tier]: {
        description: attributes.description_long || attributes.description || '',
        currency: attributes.currency || 'eur',
        price: { monthly: attributes.price, yearly: attributes.price_annual / 12 },
        pricedPerEditor: Boolean(attributes.seats_use_base_price),
      },
    };
  }, {});
}

// The highest yearly discount in the catalog, in whole percent, for "save up to".
export function getMaxYearlySaving(catalog: PlanCatalog | null): number {
  const savings = Object.values(catalog ?? {}).map(({ price }) => Math.floor((1 - price.yearly / price.monthly) * 100));
  return Math.max(0, ...savings);
}

export function formatPrice(amount: number, currency = 'eur'): string {
  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

// Loads the catalog while `enabled`. Studio sends it with a 5 minute cache header, so reopening the tab is cheap.
// When it can't be loaded the page shows the plans without prices, so there is no error to return.
export function usePlanCatalog(enabled: boolean) {
  const [catalog, setCatalog] = useState<PlanCatalog | null>(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    setHasError(false);

    (async () => {
      try {
        const response = await fetch(PLAN_CATALOG_URL);
        if (!response.ok) throw new Error(`Plan catalog request failed: ${response.status}`);
        const parsed = parsePlanCatalog(await response.json());
        if (!cancelled) setCatalog(parsed);
      } catch (error) {
        console.error('Failed to load Studio plans', error);
        if (!cancelled) setHasError(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return { catalog, isLoading: !catalog && !hasError };
}
