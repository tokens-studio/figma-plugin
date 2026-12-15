import type { ResolveTokenValuesResult } from '../tokenHelpers';

// A resolved token with the value the user typed, so references can be followed.
export type PromoToken = ResolveTokenValuesResult & { rawValue?: unknown };
