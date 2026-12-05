import i18next from 'i18next';

/**
 * A message in the user's language, for code outside React components: toasts from store effects and from the
 * Tokens Studio sync. `key` is a path in the `tokens` namespace.
 */
export function studioText(key: string, options: Record<string, unknown> = {}): string {
  // The UI initializes i18next at startup (src/app/index.tsx). Code that runs without it, such as a unit test,
  // loads it here, and only then: a test that mocks i18next itself never gets this far.
  if (!i18next.isInitialized) {
    // eslint-disable-next-line global-require
    require('@/i18n');
  }
  return i18next.t(key, { ns: 'tokens', ...options }) as string;
}
