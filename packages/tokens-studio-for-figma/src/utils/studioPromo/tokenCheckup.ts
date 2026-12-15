import { TokenTypes } from '@/constants/TokenTypes';
import { getAliasTarget } from './references';
import { toHex } from './color';
import type { PromoToken } from './types';

export type CheckId = 'references' | 'duplicates' | 'naming' | 'descriptions';

export type CheckResult = {
  id: CheckId;
  title: string;
  detail: string;
  count: number;
  // Points this check took off the score.
  cost: number;
  examples: { name: string; note?: string; color?: string }[];
};

export type Checkup = { score: number; total: number; checks: CheckResult[] };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

type Casing = 'camelCase' | 'kebab-case' | 'snake_case';

function casingOf(segment: string): Casing | null {
  if (/[a-z][A-Z]/.test(segment)) return 'camelCase';
  if (/[A-Za-z0-9]-[A-Za-z0-9]/.test(segment)) return 'kebab-case';
  if (/[A-Za-z0-9]_[A-Za-z0-9]/.test(segment)) return 'snake_case';
  return null;
}

function checkReferences(tokens: PromoToken[]): CheckResult {
  const broken = tokens.filter((token) => token.failedToResolve);
  return {
    id: 'references',
    title: broken.length ? `${plural(broken.length, 'reference')} that ${broken.length === 1 ? 'points' : 'point'} nowhere` : 'Every reference resolves',
    detail: 'A broken reference has no value, so it can’t be applied or exported.',
    count: broken.length,
    cost: Math.min(40, broken.length * 8),
    examples: broken.slice(0, 3).map((token) => ({ name: token.name, note: String(token.rawValue ?? token.value) })),
  };
}

function checkDuplicates(tokens: PromoToken[]): CheckResult {
  const byColor = new Map<string, PromoToken[]>();
  tokens.forEach((token) => {
    if (token.type !== TokenTypes.COLOR || getAliasTarget(token.rawValue)) return;
    const hex = toHex(token.value);
    if (hex) byColor.set(hex, [...(byColor.get(hex) ?? []), token]);
  });
  const repeated = [...byColor.entries()].filter(([, list]) => list.length > 1);
  const extra = repeated.reduce((sum, [, list]) => sum + list.length - 1, 0);
  return {
    id: 'duplicates',
    title: extra ? `${plural(extra, 'colour')} typed in more than once` : 'No colour is typed in twice',
    detail: 'Reference one token instead, and a change lands everywhere at once.',
    count: extra,
    cost: extra ? Math.min(20, 4 + Math.round((extra / tokens.length) * 60)) : 0,
    examples: repeated.slice(0, 3).map(([hex, list]) => ({
      name: list[0].name,
      note: `same as ${list[1].name}${list.length > 2 ? ` and ${list.length - 2} more` : ''}`,
      color: hex,
    })),
  };
}

function checkNaming(tokens: PromoToken[]): CheckResult {
  const styles = new Map<Casing, string[]>();
  tokens.forEach((token) => {
    const found = new Set(token.name.split('.').map(casingOf).filter((casing): casing is Casing => casing !== null));
    found.forEach((casing) => styles.set(casing, [...(styles.get(casing) ?? []), token.name]));
  });
  const ranked = [...styles.entries()].sort((a, b) => b[1].length - a[1].length);
  const [main, ...others] = ranked;
  const count = others.reduce((sum, [, names]) => sum + names.length, 0);
  return {
    id: 'naming',
    title: count ? `${plural(count, 'name')} not in ${main[0]}` : 'Names follow one style',
    detail: 'One naming style keeps the generated code predictable.',
    count,
    cost: count ? Math.min(15, 5 + Math.round((count / tokens.length) * 40)) : 0,
    examples: others.flatMap(([casing, names]) => names.slice(0, 2).map((name) => ({ name, note: casing }))).slice(0, 3),
  };
}

function checkDescriptions(tokens: PromoToken[]): CheckResult {
  const missing = tokens.filter((token) => !token.description);
  return {
    id: 'descriptions',
    title: missing.length ? `${plural(missing.length, 'token')} without a description` : 'Every token has a description',
    detail: 'Descriptions tell teammates and AI tools when to use a token.',
    count: missing.length,
    cost: Math.round((missing.length / tokens.length) * 15),
    examples: missing.slice(0, 3).map((token) => ({ name: token.name })),
  };
}

export function runTokenCheckup(tokens: PromoToken[]): Checkup {
  if (tokens.length === 0) return { score: 0, total: 0, checks: [] };
  const checks = [checkReferences(tokens), checkDuplicates(tokens), checkNaming(tokens), checkDescriptions(tokens)];
  const cost = checks.reduce((sum, check) => sum + check.cost, 0);
  return { score: Math.max(0, 100 - cost), total: tokens.length, checks };
}

export function describeScore(score: number): string {
  if (score >= 90) return 'In great shape';
  if (score >= 75) return 'Solid, with a few loose ends';
  if (score >= 50) return 'Worth an afternoon of cleanup';
  return 'Needs some care';
}
