import { detectFormat } from '@/utils/detectFormat';
import { createGitClient } from '@/app/store/providers/gitClient';
import type { GitCredentials } from '@/sync/gitSync';
import { readEditorDocument } from '@/utils/parseTokenValues';
import formatTokens from '@/utils/formatTokens';
import convertTokensToGroupedObject from '@/utils/convertTokensToGroupedObject';
import { TokenTypes } from '@/constants/TokenTypes';
import { getFormat, setFormat, TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';
import { convertTokenToFormat } from '@/utils/convertTokenToFormat';
import { expand } from '@/utils/expand';
import { getGroupTypeName } from '@/utils/stringifyTokens';
import { isSingleTokenInJSON } from '@/utils/is/isSingleTokenInJson';
import { isSingleBorderTokenInJSON } from '@/utils/is/isSingleBorderToken';
import { createTokensObject } from '@/app/components/createTokenObj';
import { updateTokenSetsInState } from '@/utils/tokenset/updateTokenSetsInState';
import { createMockStore } from '../../tests/config/setupTest';

const initial = getFormat();
afterEach(() => setFormat(initial));

it('still recognizes single tokens, border aliases and nested border groups in legacy files', () => {
  setFormat(TokenFormatOptions.Legacy);
  const border = { type: TokenTypes.BORDER, value: { color: '#000', width: '0' } };
  expect(isSingleTokenInJSON(border)).toBe(true);
  expect(isSingleBorderTokenInJSON(border)).toBe(true);
  expect(isSingleBorderTokenInJSON({ ...border, value: '{small}' })).toBe(true);
  expect(isSingleBorderTokenInJSON({ ...border, value: border })).toBe(false);
  expect(isSingleBorderTokenInJSON({ type: TokenTypes.NUMBER, value: 1 })).toBe(false);
  expect(getGroupTypeName('card.border.width', 3)).toBe('card.border.type');
  expect(expand(border.value)).toMatchObject({ width: { value: '0' }, color: { value: '#000' } });
});

it('converts expanded values without dropping zero, empty descriptions or inherited types', () => {
  setFormat(TokenFormatOptions.Legacy);
  const expanded = {
    width: { type: 'number', value: 0, description: '' },
    height: { type: 'number', value: 1, inheritTypeLevel: true },
    other: { $value: 'unchanged' },
  };
  expect(convertTokenToFormat(expanded, true, TokenFormatOptions.DTCG)).toEqual({
    width: { $type: 'number', $value: 0, $description: '' },
    height: { $value: 1 },
    other: expanded.other,
  });
  expect(convertTokenToFormat(expanded.width)).toEqual(expanded.width);
});

it('infers a missing type and supports a literal search containing an unmatched bracket', () => {
  expect(createTokensObject([{ name: 'color.brand[', value: '#abc' }], '[')).toHaveProperty('color.values.color');
});

it('moves mixed-format overrides and group metadata with renamed sets and drops deleted entries', () => {
  const group = [{ path: 'palette', fields: { $description: 'Palette' } }];
  const state = createMockStore({}).getState().tokenState;
  const result = updateTokenSetsInState({
    ...state,
    tokens: { light: [], dark: [], shared: [] },
    themes: [{ id: 'preview', name: 'Preview', selectedTokenSets: {} }],
    groups: { light: group, dark: group, shared: group },
    formats: { light: TokenFormatOptions.Legacy, dark: TokenFormatOptions.DTCG, shared: TokenFormatOptions.DTCG },
  }, (name, list) => {
    if (name === 'dark') return null;
    return [name === 'light' ? 'day' : name, list];
  });
  expect(result.groups).toEqual({ day: group, shared: group });
  expect(result.formats).toEqual({ day: TokenFormatOptions.Legacy, shared: TokenFormatOptions.DTCG });
  expect(result.themes[0].selectedTokenSets).toEqual({});
});

it('keeps inherited types at the same depth in nested and flat exports', () => {
  const tokens = {
    palette: [{
      name: 'dark.fg', type: TokenTypes.COLOR as const, value: '#abc', inheritTypeLevel: 2,
    }],
  };
  const settings = {
    tokens, tokenSets: ['palette'], resolvedTokens: [], format: TokenFormatOptions.DTCG,
  };
  const dark = { $type: 'color', fg: { $value: '#abc' } };
  expect(JSON.parse(formatTokens(settings))).toEqual({ palette: { dark } });
  expect(JSON.parse(formatTokens({ ...settings, includeParent: false }))).toEqual({ dark });
  expect(readEditorDocument(tokens).sets).toEqual(tokens);
});

it('does not expand a composite alias or export a source-only set', () => {
  const border = {
    name: 'outline', type: TokenTypes.BORDER as const, value: '{small}', rawValue: '{small}',
  };
  const result = convertTokensToGroupedObject([border, { ...border, name: 'source', internal__Parent: 'base' }], ['base'], {
    expandBorder: true,
    expandComposition: false,
    expandShadow: false,
    expandTypography: false,
    preserveRawValue: false,
    resolveReferences: true,
  });
  expect(result).toEqual({ outline: { type: 'border', value: '{small}' } });
});

it('refuses to configure a Git adapter for an unsupported provider', async () => {
  await expect(createGitClient({ provider: 'unavailable' } as unknown as GitCredentials, false)).rejects.toThrow('Unsupported Git provider');
});

it('ignores an empty import and opens a flat legacy list as the global set', () => {
  const store = createMockStore({});
  const token = { name: 'red', value: '#f00', type: TokenTypes.COLOR as const };
  store.dispatch.tokenState.setTokenData({ values: [token] });
  store.dispatch.tokenState.setTokenData({ values: [] });
  expect(store.getState().tokenState.tokens).toEqual({ global: [token] });
});

it('only switches the legacy format store when a caller accepts the detected document', () => {
  setFormat(TokenFormatOptions.Legacy);
  const input = { palette: { red: { $type: TokenTypes.COLOR, $value: '#f00' } } };
  expect(detectFormat(input, false)).toBe(TokenFormatOptions.DTCG);
  expect(getFormat()).toBe(TokenFormatOptions.Legacy);
  expect(detectFormat(input, true)).toBe(TokenFormatOptions.DTCG);
  expect(getFormat()).toBe(TokenFormatOptions.DTCG);
});
