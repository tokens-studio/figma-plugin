import { TokenFormat, TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';
import { TokenResolver } from '@/utils/TokenResolver';
import { mergeTokenGroups } from '@/utils/tokenHelpers';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import parseTokenValues from '@/utils/parseTokenValues';
import stringifyTokens from '@/utils/stringifyTokens';
import convertTokensToObject from '@/utils/convertTokensToObject';
import type { SetTokenDataPayload } from '@/types/payloads';

// Captured from the pre-extraction plugin. Review changes to these fixtures as file format changes.
describe('document compatibility', () => {
  const { format } = TokenFormat;
  afterEach(() => TokenFormat.setFormat(format));

  it.each([TokenFormatOptions.Legacy, TokenFormatOptions.DTCG])('opens and exports %s documents', (kind) => {
    const prefix = kind === TokenFormatOptions.DTCG ? '$' : '';
    const type = `${prefix}type`;
    const value = `${prefix}value`;
    const input = {
      base: {
        sizes: {
          [type]: 'sizing',
          md: {
            [value]: '16px',
            [`${prefix}description`]: 'Default',
            $extensions: { 'studio.tokens': { id: 'existing-id' }, vendor: { data: 1 } },
          },
          lg: { [value]: '{sizes.md} * 2', $deprecated: 'Use xl' },
        },
        font: { [type]: 'typography', [value]: { fontSize: '{sizes.md}', fontFamily: 'Inter' } },
        hidden: { [type]: 'boolean', [value]: false },
        count: { [type]: 'number', [value]: '0' },
      },
      overrides: { sizes: { md: { [type]: 'sizing', [value]: '20px' } } },
    };
    const tokens = parseTokenValues(input as unknown as SetTokenDataPayload['values']);
    const merged = mergeTokenGroups(tokens, { base: TokenSetStatus.SOURCE, overrides: TokenSetStatus.ENABLED });
    expect({
      tokens,
      resolved: new TokenResolver(merged).resolveTokenValues(),
      editor: stringifyTokens(tokens, 'base', true),
      remote: convertTokensToObject(tokens, false),
    }).toMatchSnapshot();
  });
});
