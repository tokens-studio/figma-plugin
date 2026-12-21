import chroma from 'chroma-js';
import { TokenTypes } from '@/constants/TokenTypes';
import {
  getAliasTarget, getAllDependents, getBusiestToken, getDependents,
} from './references';
import { toHex } from './color';
import type { PromoToken } from './types';

export type Question =
  | { kind: 'impact'; token: string }
  | { kind: 'closest'; color: string }
  | { kind: 'trace'; token: string };

export type AnswerRow = { name: string; note?: string; color?: string };
export type Answer = { text: string; rows: AnswerRow[]; more: number };

const MAX_ROWS = 5;

export function questionText(question: Question): string {
  switch (question.kind) {
    case 'impact': return `What changes if I edit ${question.token}?`;
    case 'closest': return `I have ${question.color} in a mockup. Which token should I use?`;
    default: return `Where does ${question.token} get its value?`;
  }
}

const row = (token: PromoToken, note?: string): AnswerRow => ({
  name: token.name,
  note: note ?? (typeof token.value === 'object' ? token.type : String(token.value)),
  ...(token.type === TokenTypes.COLOR && toHex(token.value) ? { color: String(token.value) } : {}),
});

function trace(name: string, byName: Map<string, PromoToken>): PromoToken[] {
  const chain: PromoToken[] = [];
  let current = byName.get(name);
  while (current && !chain.includes(current)) {
    chain.push(current);
    const target = getAliasTarget(current.rawValue);
    current = target ? byName.get(target) : undefined;
  }
  return chain;
}

// Questions that have an interesting answer in this file.
export function suggestQuestions(tokens: PromoToken[]): Question[] {
  const byName = new Map(tokens.map((token) => [token.name, token]));
  const dependents = getDependents(tokens);
  const questions: Question[] = [];

  const busiest = getBusiestToken(dependents);
  if (busiest) questions.push({ kind: 'impact', token: busiest.name });

  const vivid = tokens
    .filter((token) => token.type === TokenTypes.COLOR && toHex(token.value))
    .sort((a, b) => chroma(String(b.value)).get('lch.c') - chroma(String(a.value)).get('lch.c'))[0];
  // A near miss: the kind of colour that slips into a mockup.
  if (vivid) questions.push({ kind: 'closest', color: chroma(String(vivid.value)).alpha(1).brighten(0.25).hex() });

  const deepest = tokens
    .map((token) => ({ name: token.name, depth: trace(token.name, byName).length }))
    .sort((a, b) => b.depth - a.depth)[0];
  if (deepest && deepest.depth > 1) questions.push({ kind: 'trace', token: deepest.name });

  return questions;
}

export function answerQuestion(question: Question, tokens: PromoToken[]): Answer {
  const byName = new Map(tokens.map((token) => [token.name, token]));

  if (question.kind === 'impact') {
    const names = getAllDependents(question.token, getDependents(tokens));
    if (names.length === 0) {
      return { text: `Nothing else points at ${question.token}, so only the layers that use it directly will change.`, rows: [], more: 0 };
    }
    return {
      text: `${names.length} ${names.length === 1 ? 'token changes' : 'tokens change'} with it, because ${names.length === 1 ? 'it references' : 'they reference'} ${question.token} directly or through another token.`,
      rows: names.slice(0, MAX_ROWS).map((name) => row(byName.get(name)!)),
      more: Math.max(0, names.length - MAX_ROWS),
    };
  }

  if (question.kind === 'closest') {
    const ranked = tokens
      .filter((token) => token.type === TokenTypes.COLOR && toHex(token.value))
      .map((token) => ({ token, distance: chroma.deltaE(question.color, String(token.value)) }))
      .sort((a, b) => a.distance - b.distance);
    if (ranked.length === 0) return { text: 'This file has no colour tokens yet.', rows: [], more: 0 };
    const [best] = ranked;
    return {
      text: best.distance < 1
        ? `That is ${best.token.name}.`
        : `Use ${best.token.name}. It is the closest of your ${ranked.length} colour tokens${best.distance < 8 ? ', and few people would see the difference' : ', but the difference is visible, so check it with your team'}.`,
      rows: ranked.slice(0, 3).map(({ token }) => row(token)),
      more: 0,
    };
  }

  const chain = trace(question.token, byName);
  const last = chain[chain.length - 1];
  if (!last) return { text: `I can’t find ${question.token} in this file.`, rows: [], more: 0 };
  return {
    text: chain.length > 1
      ? `It follows ${chain.length - 1} ${chain.length === 2 ? 'reference' : 'references'} and ends at ${last.name}.`
      : 'Its value is typed in directly. It doesn’t reference another token.',
    rows: chain.slice(0, MAX_ROWS).map((token) => row(token, typeof token.rawValue === 'object' ? token.type : String(token.rawValue ?? token.value))),
    more: Math.max(0, chain.length - MAX_ROWS),
  };
}
