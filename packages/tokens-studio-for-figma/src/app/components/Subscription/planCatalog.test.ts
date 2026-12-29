import { formatPrice, getMaxYearlySaving, parsePlanCatalog } from './planCatalog';

const plan = (id: string, attributes = {}) => ({
  id,
  attributes: {
    description: 'Short', description_long: 'Long', price: 49, price_annual: 468, seats_use_base_price: true, currency: 'eur', ...attributes,
  },
});

describe('parsePlanCatalog', () => {
  it('reads monthly prices for both billing cycles, and how the plan is charged', () => {
    const catalog = parsePlanCatalog({
      data: [plan('team'), plan('organisation', { price: 599, price_annual: 5988, seats_use_base_price: false })],
    });

    expect(catalog.team).toEqual({
      description: 'Long', currency: 'eur', price: { monthly: 49, yearly: 39 }, pricedPerEditor: true,
    });
    expect(catalog.organization?.price).toEqual({ monthly: 599, yearly: 499 });
    expect(catalog.organization?.pricedPerEditor).toBe(false);
  });

  it('skips plans the plugin does not show and plans without a price', () => {
    expect(parsePlanCatalog({ data: [plan('essential'), plan('team', { price: null })] })).toEqual({});
  });

  it('rejects a response without plans', () => {
    expect(() => parsePlanCatalog({})).toThrow('Invalid plan catalog');
  });
});

describe('getMaxYearlySaving', () => {
  it('is the highest discount in whole percent, and 0 without a catalog', () => {
    const catalog = parsePlanCatalog({ data: [plan('team'), plan('organisation', { price: 599, price_annual: 5988 })] });
    expect(getMaxYearlySaving(catalog)).toBe(20);
    expect(getMaxYearlySaving(null)).toBe(0);
  });
});

describe('formatPrice', () => {
  it('shows cents only when there are any', () => {
    expect(formatPrice(39)).toBe('€39');
    expect(formatPrice(41.5, 'usd')).toBe('$41.50');
  });
});
