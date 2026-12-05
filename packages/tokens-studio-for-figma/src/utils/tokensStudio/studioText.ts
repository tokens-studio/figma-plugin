import i18next from 'i18next';
// Initializes i18next with the plugin's languages wherever this runs first (the UI loads it anyway).
import '@/i18n';

/**
 * A message in the user's language, for code outside React components: toasts from store effects and from the
 * Tokens Studio sync. `key` is a path in the `tokens` namespace.
 */
export function studioText(key: string, options: Record<string, unknown> = {}): string {
  return i18next.t(key, { ns: 'tokens', ...options }) as string;
}
