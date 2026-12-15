import { create } from 'zustand';
import { track } from '@/utils/analytics';
import type { Question } from '@/utils/studioPromo/askTokens';
import type { PlanId } from '@/utils/studioPromo/plans';

// A journey shows one thing Studio does, on the user's own tokens, and ends on a way into Studio.
export type JourneyId = 'code' | 'checkup' | 'ask' | 'docs' | 'card' | 'move' | 'team';

// Who is looking. Decides what every call to action says and does.
export type Audience = 'anonymous' | 'free' | 'team' | 'organization';

export type HubView = 'explore' | 'plans';

type Journey = { id: JourneyId; source: string; question?: Question };

// A message after something the user just did. Each id is shown once, and two closed ones silence the rest.
export type Nudge = { id: string; text: string; action: string; journey: JourneyId };
const MAX_CLOSED_NUDGES = 2;

type StudioPromoState = {
  journey: Journey | null;
  // Prototype only: look at the plugin as someone on another plan. `null` uses the real account.
  audienceOverride: Audience | null;
  hubView: HubView;
  // The plan to open first in the plans view, when a prompt was about one.
  preferredPlan: PlanId | null;
  dismissed: string[];
  lastScore: number | null;
  nudge: Nudge | null;
  shownNudges: string[];
  closedNudges: number;
  open: (id: JourneyId, source: string, question?: Question) => void;
  close: () => void;
  setHubView: (view: HubView, preferredPlan?: PlanId) => void;
  notify: (nudge: Nudge) => void;
  endNudge: (closedByUser?: boolean) => void;
  dismiss: (id: string) => void;
  setAudienceOverride: (audience: Audience | null) => void;
  setLastScore: (score: number) => void;
};

export const useStudioPromoStore = create<StudioPromoState>((set, get) => ({
  journey: null,
  audienceOverride: null,
  hubView: 'explore',
  preferredPlan: null,
  dismissed: [],
  lastScore: null,
  nudge: null,
  shownNudges: [],
  closedNudges: 0,
  open: (id, source, question) => {
    track('Studio Journey Opened', { journey: id, source });
    set({ journey: { id, source, question } });
  },
  close: () => {
    const { journey } = get();
    if (journey) track('Studio Journey Closed', { journey: journey.id, source: journey.source });
    set({ journey: null });
  },
  setHubView: (hubView, preferredPlan) => set({ hubView, preferredPlan: preferredPlan ?? null }),
  notify: (nudge) => {
    const { nudge: current, shownNudges, closedNudges } = get();
    if (current || closedNudges >= MAX_CLOSED_NUDGES || shownNudges.includes(nudge.id)) return;
    track('Studio Nudge Shown', { nudge: nudge.id });
    set({ nudge, shownNudges: [...shownNudges, nudge.id] });
  },
  endNudge: (closedByUser = false) => set((state) => ({ nudge: null, closedNudges: state.closedNudges + (closedByUser ? 1 : 0) })),
  // Lasts until the plugin closes. A shipped version should remember it per user.
  dismiss: (id) => {
    track('Studio Promo Dismissed', { promo: id });
    set((state) => ({ dismissed: [...state.dismissed, id] }));
  },
  setAudienceOverride: (audienceOverride) => set({
    audienceOverride, dismissed: [], nudge: null, shownNudges: [], closedNudges: 0,
  }),
  setLastScore: (lastScore) => set({ lastScore }),
}));
