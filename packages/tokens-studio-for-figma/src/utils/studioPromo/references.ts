import type { PromoToken } from './types';

const REFERENCE = /\{([^{}]+)\}/g;

// Names of the tokens a value points at. Composite values are searched as JSON, where `{` also opens an object,
// so only names that exist are kept.
export function getReferences(rawValue: unknown, known: Set<string>): string[] {
  const text = typeof rawValue === 'string' ? rawValue : JSON.stringify(rawValue ?? '');
  const names = new Set<string>();
  for (const match of text.matchAll(REFERENCE)) {
    const name = match[1].trim();
    if (known.has(name)) names.add(name);
  }
  return [...names];
}

// The single token a value is an alias of, or null when the value is literal or computed.
export function getAliasTarget(rawValue: unknown): string | null {
  if (typeof rawValue !== 'string') return null;
  const match = rawValue.trim().match(/^\{([^{}]+)\}$/);
  return match ? match[1].trim() : null;
}

// For each token, the tokens that point at it directly.
export function getDependents(tokens: PromoToken[]): Map<string, string[]> {
  const known = new Set(tokens.map((token) => token.name));
  const dependents = new Map<string, string[]>();
  tokens.forEach((token) => {
    getReferences(token.rawValue, known).forEach((name) => {
      dependents.set(name, [...(dependents.get(name) ?? []), token.name]);
    });
  });
  return dependents;
}

// Everything that changes when `name` changes, following references all the way.
export function getAllDependents(name: string, dependents: Map<string, string[]>): string[] {
  const seen = new Set<string>();
  const queue = [...(dependents.get(name) ?? [])];
  while (queue.length > 0) {
    const next = queue.shift()!;
    if (next !== name && !seen.has(next)) {
      seen.add(next);
      queue.push(...(dependents.get(next) ?? []));
    }
  }
  return [...seen];
}

// The token most others depend on. Only the most referenced ones are followed, which keeps large files fast.
export function getBusiestToken(dependents: Map<string, string[]>): { name: string; count: number } | null {
  return [...dependents.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 40)
    .map(([name]) => ({ name, count: getAllDependents(name, dependents).length }))
    .sort((a, b) => b.count - a.count)[0] ?? null;
}
