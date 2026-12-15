import { TokenTypes } from '@/constants/TokenTypes';
import { getAliasTarget } from './references';
import { toRgba } from './color';
import type { PromoToken } from './types';

export type CodeFormatId = 'css' | 'typescript' | 'swift' | 'compose' | 'android' | 'flutter' | 'react-native' | 'dtcg';

export const CODE_FORMATS: { id: CodeFormatId; name: string; file: string }[] = [
  {
    id: 'css', name: 'CSS', file: 'tokens.css',
  },
  {
    id: 'typescript', name: 'TypeScript', file: 'tokens.ts',
  },
  {
    id: 'swift', name: 'SwiftUI', file: 'Tokens.swift',
  },
  {
    id: 'compose', name: 'Compose', file: 'Tokens.kt',
  },
  {
    id: 'android', name: 'Android', file: 'tokens.xml',
  },
  {
    id: 'flutter', name: 'Flutter', file: 'tokens.dart',
  },
  {
    id: 'react-native', name: 'React Native', file: 'tokens.native.ts',
  },
  {
    id: 'dtcg', name: 'DTCG', file: 'tokens.json',
  },
];

// One line of the preview. `value` is the part to highlight and `color` is shown as a swatch beside the line.
export type CodeLine = { text: string; value?: string; color?: string };
export type CodePreview = { lines: CodeLine[]; shown: number; total: number };

const UNITLESS = new Set<string>([
  TokenTypes.OPACITY, TokenTypes.FONT_WEIGHTS, TokenTypes.LINE_HEIGHTS, TokenTypes.NUMBER,
]);

const words = (name: string) => name.split(/[^A-Za-z0-9]+|(?<=[a-z])(?=[A-Z])/).filter(Boolean);
const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
// Identifiers can't start with a digit.
const safe = (name: string) => (/^\d/.test(name) ? `_${name}` : name);
export const kebab = (name: string) => words(name).join('-').toLowerCase();
const snake = (name: string) => safe(words(name).join('_').toLowerCase());
const camel = (name: string) => safe(words(name).map((word, i) => (i === 0 ? word.charAt(0).toLowerCase() + word.slice(1) : capitalize(word))).join(''));

type Literal =
  | { kind: 'color'; rgba: [number, number, number, number]; text: string }
  | { kind: 'size'; number: number; unit: string }
  | { kind: 'number'; number: number }
  | { kind: 'text'; text: string };

function toLiteral(token: PromoToken): Literal {
  const value = token.value as string | number;
  if (token.type === TokenTypes.COLOR) {
    const rgba = toRgba(value);
    return rgba ? { kind: 'color', rgba, text: String(value) } : { kind: 'text', text: String(value) };
  }
  const match = String(value).trim().match(/^(-?\d*\.?\d+)(px|rem|em|%|ms|s)?$/);
  if (!match) return { kind: 'text', text: String(value) };
  const number = Number(match[1]);
  if (match[2]) return { kind: 'size', number, unit: match[2] };
  return UNITLESS.has(token.type) ? { kind: 'number', number } : { kind: 'size', number, unit: 'px' };
}

const hex2 = (n: number) => Math.round(n).toString(16).padStart(2, '0').toUpperCase();
const argb = ([r, g, b, a]: [number, number, number, number]) => `${hex2(a * 255)}${hex2(r)}${hex2(g)}${hex2(b)}`;
const unit = (n: number) => (n / 255).toFixed(3);
// Points and pixels on native platforms: rem is relative to 16.
const px = (number: number, cssUnit: string) => (cssUnit === 'rem' || cssUnit === 'em' ? number * 16 : number);
const quote = (text: string) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const doubleQuote = (text: string) => JSON.stringify(text);

type Writer = { head: string[]; tail: string[]; line: (token: PromoToken, literal: Literal, names: Set<string>) => { before: string; value: string; after: string } };

const isLength = (cssUnit: string) => ['px', 'rem', 'em'].includes(cssUnit);

const WRITERS: Record<Exclude<CodeFormatId, 'dtcg'>, Writer> = {
  css: {
    head: [':root {'],
    tail: ['}'],
    line: (token, literal, names) => {
      const alias = getAliasTarget(token.rawValue);
      let value: string;
      if (alias && names.has(alias)) value = `var(--${kebab(alias)})`;
      else if (literal.kind === 'size') value = `${literal.number}${literal.unit}`;
      else if (literal.kind === 'number') value = String(literal.number);
      else value = literal.text;
      return { before: `  --${kebab(token.name)}: `, value, after: ';' };
    },
  },
  typescript: {
    head: [],
    tail: [],
    line: (token, literal) => {
      let value: string;
      if (literal.kind === 'number') value = String(literal.number);
      else if (literal.kind === 'size') value = quote(`${literal.number}${literal.unit}`);
      else value = quote(literal.text);
      return { before: `export const ${camel(token.name)} = `, value, after: ';' };
    },
  },
  swift: {
    head: ['import SwiftUI', '', 'enum Tokens {'],
    tail: ['}'],
    line: (token, literal) => {
      let value: string;
      if (literal.kind === 'color') {
        const [r, g, b, a] = literal.rgba;
        value = `Color(red: ${unit(r)}, green: ${unit(g)}, blue: ${unit(b)}${a < 1 ? `, opacity: ${a}` : ''})`;
      } else if (literal.kind === 'size') value = isLength(literal.unit) ? `CGFloat(${px(literal.number, literal.unit)})` : doubleQuote(`${literal.number}${literal.unit}`);
      else value = literal.kind === 'number' ? String(literal.number) : doubleQuote(literal.text);
      return { before: `  static let ${camel(token.name)} = `, value, after: '' };
    },
  },
  compose: {
    head: ['object Tokens {'],
    tail: ['}'],
    line: (token, literal) => {
      let value: string;
      if (literal.kind === 'color') value = `Color(0x${argb(literal.rgba)})`;
      else if (literal.kind === 'size') value = isLength(literal.unit) ? `${px(literal.number, literal.unit)}.dp` : doubleQuote(`${literal.number}${literal.unit}`);
      else value = literal.kind === 'number' ? String(literal.number) : doubleQuote(literal.text);
      return { before: `  val ${camel(token.name)} = `, value, after: '' };
    },
  },
  android: {
    head: ['<resources>'],
    tail: ['</resources>'],
    line: (token, literal) => {
      let tag = 'string';
      let value: string;
      if (literal.kind === 'color') {
        tag = 'color';
        value = `#${argb(literal.rgba)}`;
      } else if (literal.kind === 'size') {
        if (isLength(literal.unit)) tag = 'dimen';
        value = isLength(literal.unit) ? `${px(literal.number, literal.unit)}dp` : `${literal.number}${literal.unit}`;
      } else value = literal.kind === 'number' ? String(literal.number) : literal.text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      return { before: `  <${tag} name="${snake(token.name)}">`, value, after: `</${tag}>` };
    },
  },
  flutter: {
    head: ["import 'package:flutter/material.dart';", '', 'abstract final class Tokens {'],
    tail: ['}'],
    line: (token, literal) => {
      let value: string;
      if (literal.kind === 'color') value = `Color(0x${argb(literal.rgba)})`;
      else if (literal.kind === 'size') value = isLength(literal.unit) ? String(px(literal.number, literal.unit)) : quote(`${literal.number}${literal.unit}`);
      else value = literal.kind === 'number' ? String(literal.number) : quote(literal.text);
      return { before: `  static const ${camel(token.name)} = `, value, after: ';' };
    },
  },
  'react-native': {
    head: ['export const tokens = {'],
    tail: ['} as const;'],
    line: (token, literal) => {
      let value: string;
      if (literal.kind === 'size') value = isLength(literal.unit) ? String(px(literal.number, literal.unit)) : quote(`${literal.number}${literal.unit}`);
      else if (literal.kind === 'number') value = String(literal.number);
      else value = quote(literal.text);
      return { before: `  ${camel(token.name)}: `, value, after: ',' };
    },
  },
};

const DTCG_TYPES: Record<string, string> = {
  [TokenTypes.COLOR]: 'color',
  [TokenTypes.SPACING]: 'dimension',
  [TokenTypes.SIZING]: 'dimension',
  [TokenTypes.DIMENSION]: 'dimension',
  [TokenTypes.BORDER_RADIUS]: 'dimension',
  [TokenTypes.BORDER_WIDTH]: 'dimension',
  [TokenTypes.FONT_SIZES]: 'dimension',
  [TokenTypes.FONT_FAMILIES]: 'fontFamily',
  [TokenTypes.FONT_WEIGHTS]: 'fontWeight',
};

function writeDtcg(tokens: PromoToken[]): CodeLine[] {
  const root: Record<string, any> = Object.create(null);
  tokens.forEach((token) => {
    const path = token.name.split('.');
    const leaf = path.reduce((node, key) => {
      if (!(key in node)) node[key] = Object.create(null);
      return node[key];
    }, root);
    leaf.$type = DTCG_TYPES[token.type] ?? token.type;
    leaf.$value = token.rawValue ?? token.value;
  });
  return JSON.stringify(root, null, 2).split('\n').map((text) => ({ text }));
}

// Only tokens with one plain value are previewed. Typography, shadows and other composites need the real exporter.
export function getPreviewableTokens(tokens: PromoToken[]): PromoToken[] {
  return tokens.filter((token) => !token.failedToResolve
    && ['string', 'number'].includes(typeof token.value)
    && String(token.value) !== ''
    && !String(token.value).includes('{'));
}

// Items taken evenly across a list, so a palette shows more than its greys.
const spread = <T>(list: T[], count: number) => (list.length <= count
  ? list
  : Array.from({ length: count }, (_, i) => list[Math.floor(((i + 0.5) * list.length) / count)]));

// An even taste of the file: a third colours, the rest type by type, in the file's order.
export function pickSample(tokens: PromoToken[], limit: number): PromoToken[] {
  const groups = new Map<string, PromoToken[]>();
  tokens.forEach((token) => groups.set(token.type, [...(groups.get(token.type) ?? []), token]));
  const picked = new Set(spread(groups.get(TokenTypes.COLOR) ?? [], Math.floor(limit / 3)));
  const lists = [...groups.values()];
  const target = Math.min(limit, tokens.length);
  for (let i = 0; picked.size < target; i += 1) {
    lists.forEach((list) => {
      // Colours had their turn; they fill up only when nothing else is left.
      const hasTurn = list[0].type !== TokenTypes.COLOR || lists.every((other) => other === list || i >= other.length);
      const next = hasTurn ? list.find((token) => !picked.has(token)) : undefined;
      if (next && picked.size < target) picked.add(next);
    });
  }
  return tokens.filter((token) => picked.has(token));
}

// One token as one line of code, or null when its value can't be shown on a line.
export function tokenToCodeLine(token: PromoToken, format: Exclude<CodeFormatId, 'dtcg'>, names: Set<string>): string | null {
  if (getPreviewableTokens([token]).length === 0) return null;
  const { before, value, after } = WRITERS[format].line(token, toLiteral(token), names);
  return `${before}${value}${after}`.trim();
}

export function tokensToCode(tokens: PromoToken[], format: CodeFormatId, limit = 14): CodePreview {
  const usable = getPreviewableTokens(tokens);
  const sample = pickSample(usable, limit);
  const counts = { shown: sample.length, total: tokens.length };
  if (format === 'dtcg') return { lines: writeDtcg(sample), ...counts };

  const writer = WRITERS[format];
  const names = new Set(usable.map((token) => token.name));
  const body = sample.map((token): CodeLine => {
    const { before, value, after } = writer.line(token, toLiteral(token), names);
    return {
      text: `${before}${value}${after}`,
      value,
      ...(token.type === TokenTypes.COLOR && toRgba(token.value) ? { color: String(token.value) } : {}),
    };
  });
  return { lines: [...writer.head.map((text) => ({ text })), ...body, ...writer.tail.map((text) => ({ text }))], ...counts };
}
