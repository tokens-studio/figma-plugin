import chroma from 'chroma-js';
import { TokenTypes } from '@/constants/TokenTypes';
import { getBusiestToken, getDependents, getReferences } from './references';
import { toHex } from './color';
import type { PromoToken } from './types';

export type SystemCard = {
  archetype: string;
  line: string;
  tokens: number;
  sets: number;
  themes: number;
  // Share of tokens that reference another token, 0 to 100.
  connected: number;
  busiest: { name: string; count: number } | null;
  colors: string[];
};

function pickArchetype(tokens: number, sets: number, connected: number, colorShare: number): [string, string] {
  if (connected >= 50) return ['The Architect', 'Change one token and half the system follows.'];
  if (colorShare >= 0.7) return ['The Colourist', 'Most of this system is colour.'];
  if (sets >= 8) return ['The Collector', `${sets} token sets, each with its place.`];
  if (tokens <= 60) return ['The Minimalist', 'Few tokens, and no room for strays.'];
  return ['The All-rounder', 'A bit of everything a product needs.'];
}

export function buildSystemCard(tokens: PromoToken[], sets: number, themes: number): SystemCard {
  const known = new Set(tokens.map((token) => token.name));
  const dependents = getDependents(tokens);
  const connectedCount = tokens.filter((token) => getReferences(token.rawValue, known).length > 0).length;
  const connected = tokens.length ? Math.round((connectedCount / tokens.length) * 100) : 0;
  const colorTokens = tokens.filter((token) => token.type === TokenTypes.COLOR);
  const colors = [...new Set(colorTokens.map((token) => toHex(token.value)?.slice(0, 7)).filter((hex): hex is string => !!hex))];
  const busiest = getBusiestToken(dependents);
  const [archetype, line] = pickArchetype(tokens.length, sets, connected, tokens.length ? colorTokens.length / tokens.length : 0);

  return {
    archetype, line, tokens: tokens.length, sets, themes, connected, busiest, colors,
  };
}

// Colours ordered so neighbours look related: greys by lightness first, then around the colour wheel.
export function sortColors(colors: string[]): string[] {
  const key = (color: string) => {
    const [h, s, l] = chroma(color).hsl();
    return s < 0.08 || Number.isNaN(h) ? l : 10 + Math.round(h / 24) * 10 + l;
  };
  return [...colors].sort((a, b) => key(a) - key(b));
}
