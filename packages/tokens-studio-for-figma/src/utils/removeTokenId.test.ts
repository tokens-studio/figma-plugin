import type { SingleToken } from '@/types/tokens';
import removeIdPropertyFromTokens from './removeIdPropertyFromTokens';
import removeTokenId, { removeGeneratedTokenId } from './removeTokenId';

const token = ($extensions?: unknown) => ({
  name: 'a', type: 'color', value: '#000', ...($extensions === undefined ? {} : { $extensions }),
}) as SingleToken;
const modify = { type: 'lighten', value: '0.5', space: 'sRGB' };

describe('removeGeneratedTokenId', () => {
  it.each([
    ['only the id', { 'studio.tokens': { id: 'x' } }, undefined],
    ['the id next to a modifier and urn', { 'studio.tokens': { id: 'x', modify, urn: 'y' } }, { 'studio.tokens': { modify, urn: 'y' } }],
    ['the id next to other extensions', { id: 'studio-1', 'com.figma.scopes': [], 'studio.tokens': { id: 'x' } }, { id: 'studio-1', 'com.figma.scopes': [] }],
  ])('removes %s', (_, before, after) => {
    const input = token(before);
    const copy = JSON.parse(JSON.stringify(input));

    expect(removeGeneratedTokenId(input)).toStrictEqual(token(after));
    expect(input).toEqual(copy);
  });

  it.each([
    undefined, null, {}, { id: 'studio-1' }, { 'studio.tokens': { modify } }, { 'studio.tokens': null }, { 'studio.tokens': 'text' },
  ])('returns the same token for $extensions %j', ($extensions) => {
    const input = token($extensions);
    expect(removeGeneratedTokenId(input)).toBe(input);
  });
});

describe('removeTokenId', () => {
  it.each([
    [{ id: 'studio-1', 'studio.tokens': { id: 'x' } }, undefined],
    [{ id: 'studio-1', 'studio.tokens': { id: 'x', modify }, 'com.figma.scopes': [] }, { 'studio.tokens': { modify }, 'com.figma.scopes': [] }],
    [{ 'studio.tokens': {} }, undefined],
    [undefined, undefined],
  ])('turns $extensions %j into %j', (before, after) => {
    expect(removeTokenId(token(before))).toStrictEqual(token(after));
  });

  it.each(['text', ['a'], { 'studio.tokens': [] }, { 'studio.tokens': 'text' }])('leaves unexpected $extensions %j as they are', ($extensions) => {
    expect(removeTokenId(token($extensions))).toStrictEqual(token($extensions));
  });
});

describe('removeIdPropertyFromTokens', () => {
  it('keeps every token set, whatever its name', () => {
    const tokens = JSON.parse('{"__proto__":[{"name":"a","type":"color","value":"#000"}],"empty":[]}');
    expect(JSON.stringify(removeIdPropertyFromTokens(tokens))).toBe(JSON.stringify(tokens));
  });
});
