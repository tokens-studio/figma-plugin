import posthog from './posthog';
import pjs from '../../package.json';
import { hashFigmaUserId } from './hashFigmaId';

export function track(name: string, opts: Record<string, any> = {}) {
  if (process.env.POSTHOG_KEY) {
    const data: Record<string, any> = { ...opts, source: 'figma-plugin' };
    if (typeof data.figmaId === 'string') {
      data.figmaId = hashFigmaUserId(data.figmaId);
    }
    if (typeof data.userId === 'string') {
      data.userId = hashFigmaUserId(data.userId);
    }
    posthog.capture(name, data);
  }
}

export function identify({ userId, figmaId }: { userId: string; figmaId?: string | null }) {
  if (process.env.POSTHOG_KEY && figmaId) {
    const hashedFigmaId = hashFigmaUserId(figmaId);
    const hashedUserId = hashFigmaUserId(userId);
    posthog.identify(hashedFigmaId, {
      USER_ID: hashedUserId,
      FIGMA_USER_ID: hashedFigmaId,
      version: pjs.version,
    });
  }
}

export function setUserData(data: { [key: string]: string }) {
  if (process.env.POSTHOG_KEY) {
    const filtered = { ...data };
    delete filtered.userName;
    posthog.setPersonProperties(filtered);
  }
}

export function initializeAnalytics() {
  if (process.env.POSTHOG_KEY) {
    posthog.init(process.env.POSTHOG_KEY, {
      api_host: process.env.POSTHOG_HOST || 'https://eu.i.posthog.com',
      disable_cookie: true,
      disable_persistence: true,
      autocapture: false,
      capture_pageview: false,
    });
  }
}
