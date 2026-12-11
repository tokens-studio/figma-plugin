import pjs from '../../package.json';
import { hashFigmaUserId } from './hashFigmaId';

type PostHogType = typeof import('posthog-js').default;
let posthog: PostHogType | null = null;

async function getPosthog(): Promise<PostHogType | null> {
  if (!process.env.POSTHOG_KEY) return null;
  if (!posthog) {
    posthog = (await import(/* webpackChunkName: "posthog" */ 'posthog-js')).default;
  }
  return posthog;
}

export function track(name: string, opts: Record<string, any> = {}) {
  if (!process.env.POSTHOG_KEY) return;
  getPosthog().then((ph) => {
    if (!ph) return;
    const data: Record<string, any> = { ...opts, source: 'figma-plugin' };
    if (typeof data.figmaId === 'string') {
      data.figmaId = hashFigmaUserId(data.figmaId);
    }
    if (typeof data.userId === 'string') {
      data.userId = hashFigmaUserId(data.userId);
    }
    ph.capture(name, data);
  });
}

export function identify({ userId, figmaId }: { userId: string; figmaId?: string | null }) {
  if (!process.env.POSTHOG_KEY || !figmaId) return;
  const hashedFigmaId = hashFigmaUserId(figmaId);
  const hashedUserId = hashFigmaUserId(userId);
  getPosthog().then((ph) => {
    if (!ph) return;
    ph.identify(hashedFigmaId, {
      USER_ID: hashedUserId,
      FIGMA_USER_ID: hashedFigmaId,
      version: pjs.version,
    });
  });
}

export function setUserData(data: { [key: string]: string }) {
  if (!process.env.POSTHOG_KEY) return;
  const filtered = { ...data };
  delete filtered.userName;
  getPosthog().then((ph) => ph?.setPersonProperties(filtered));
}

export function initializeAnalytics() {
  if (!process.env.POSTHOG_KEY) return;
  getPosthog().then((ph) => {
    if (!ph) return;
    ph.init(process.env.POSTHOG_KEY!, {
      api_host: process.env.POSTHOG_HOST || 'https://eu.i.posthog.com',
      disable_cookie: true,
      disable_persistence: true,
      autocapture: false,
      capture_pageview: false,
    });
  });
}
