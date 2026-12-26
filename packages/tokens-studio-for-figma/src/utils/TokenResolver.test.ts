import { dropShadow, makeToken, resolvedToken } from '@/utils/test/tokens';
import { TokenTypes } from '../constants/TokenTypes';
import { defaultTokenResolver } from './TokenResolver';

const singleShadowToken = {
  type: TokenTypes.BOX_SHADOW,
  description: 'the one with one shadow',
  value: dropShadow('{colors.red.500}', 0, 10, 0),
};

const multipleShadowToken = {
  type: TokenTypes.BOX_SHADOW,
  description: 'the one with multiple shadow',
  resolvedValueWithReferences: [
    dropShadow('rgba({colors.red.500}, 0.5)', 0, 2, 4),
    dropShadow('{theme.accent.subtle}', 4, 4, 4),
    dropShadow('#000000', 8, 16, 4),
  ],
  value: [
    dropShadow('rgba({colors.red.500}, 0.5)', 0, 2, 4),
    dropShadow('{theme.accent.subtle}', 4, 4, 4),
    dropShadow('#000000', 8, 16, 4),
  ],
};

const resolvedTypographyToken = {
  type: TokenTypes.TYPOGRAPHY,
  value: {
    fontFamily: 'IBM Plex Serif',
    fontWeight: 'bold',
    fontSize: '{size.25}',
    lineHeight: 0,
    letterSpacing: 0,
    paragraphSpacing: 0,
    textCase: 'uppercase',
    textDecoration: 'none',
  },
};

const resolvedTypographyFontFamilyToken = {
  type: TokenTypes.TYPOGRAPHY,
  value: {
    fontFamily: 'Arial',
  },
};

const unResolvedTypographyToken = {
  type: TokenTypes.TYPOGRAPHY,
  value: {
    fontFamily: 'IBM Plex Serif',
    fontWeight: 'bold',
    fontSize: '{size.0}',
    lineHeight: 0,
    letterSpacing: 0,
    paragraphSpacing: 0,
    textCase: 'uppercase',
    textDecoration: 'none',
  },
};

const unResolvedSingleShadowToken = {
  type: TokenTypes.BOX_SHADOW,
  description: 'the one with one shadow',
  value: dropShadow('{colors.blue.500}', 0, 10, 0),
};

const unResolvedMultipleShadowToken = {
  type: TokenTypes.BOX_SHADOW,
  description: 'the one with multiple shadow',
  value: [
    dropShadow('rgba({colors.blue.500}, 0.5)', 0, 2, 4),
    dropShadow('{theme.accent.subtle}', 4, 4, 4),
    dropShadow('#000000', 8, 16, 4),
  ],
};

const tokens = [
  { name: 'foo', value: 3 },
  { name: 'bar', value: '{foo}' },
  { name: 'boo', value: '{baz}' },
  { name: 'math', value: '{foo} * 2' },
  { name: 'mathWrong', value: '{foo} * {boo}' },
  { name: 'colors.red.500', value: '#ff0000' },
  { name: 'opacity.default', value: '0.2 + 0.2' },
  { name: 'opacity.full', value: '{opacity.default} + 0.6' },
  { name: 'theme.accent.default', value: 'rgba({colors.red.500}, 0.5)' },
  { name: 'theme.accent.subtle', value: 'rgba({colors.red.500}, {opacity.default})' },
  { name: 'theme.accent.deep', value: 'rgba({theme.accent.default}, {opacity.full})' },
  { name: 'spacing.xs', value: '{spacing.xs}' },
  { name: 'shadow.single', ...singleShadowToken },
  { name: 'shadow.multiple', ...multipleShadowToken },
  { name: 'opacity.40', value: '40%' },
  { name: 'border-radius.7', value: '24px' },
  {
    name: 'composition.single',
    type: 'composition',
    value: {
      opacity: '{opacity.40}',
    },
  },
  {
    name: 'composition.multiple',
    type: 'composition',
    value: {
      opacity: '{opacity.40}',
      borderRadius: '{border-radius.7}',
    },
  },
  {
    name: 'composition.alias',
    type: 'composition',
    value: {
      fill: '{colors.red.500}',
    },
  },
  { name: 'size.25', value: '2px' },
  { name: 'typography.resolved', ...resolvedTypographyToken },
  { name: 'typography.unResolved', ...unResolvedTypographyToken },
  { name: 'shadow.unResolvedSingle', ...unResolvedSingleShadowToken },
  { name: 'shadow.unResolvedMultiple', ...unResolvedMultipleShadowToken },
  {
    name: 'shadow.shadowAlias',
    value: '{shadow.single}',
    description: 'the one with a nested shadow alias',
    type: TokenTypes.BOX_SHADOW,
  },
  {
    name: 'shadow.shadowAlias1',
    value: '{shadow.unResolvedSingle}',
    description: 'the one with a nested shadow alias',
    type: TokenTypes.BOX_SHADOW,
  },
  {
    name: 'shadow.shadowAlias2',
    value: '{shadow.multiple}',
    description: 'the one with multiple nested shadow alias',
    type: TokenTypes.BOX_SHADOW,
  },
  {
    name: 'colors.modify',
    value: '#00a2ba',
    $extensions: {
      'studio.tokens': {
        modify: {
          type: 'darken',
          value: '0.3',
          space: 'srgb',
        },
      },
    },
    description: 'color with modifier',
    type: TokenTypes.COLOR,
  },
  {
    name: 'colors.white',
    value: '#00a2ba',
    description: 'color with modifier',
    type: TokenTypes.COLOR,
  },
  {
    name: 'colors.alias-modify',
    value: '$colors.white',
    $extensions: {
      'studio.tokens': {
        modify: {
          type: 'darken',
          value: '0.3',
          space: 'srgb',
        },
      },
    },
    description: 'color with alias modifier',
    type: TokenTypes.COLOR,
  },
  {
    name: 'typography.all',
    value: {
      fontFamily: 'IBM Plex Sans',
      fontWeight: 'bold',
    },
    type: TokenTypes.TYPOGRAPHY,
  },
  makeToken('deepreference', TokenTypes.FONT_FAMILIES, '{typography.all.fontFamily}'),
  makeToken('colors.lilac.500', TokenTypes.COLOR, '#ff0000'),
  makeToken('primary', TokenTypes.OTHER, 'lilac'),
  makeToken('nestedprimary', TokenTypes.OTHER, '{primary}'),
  makeToken('thatprimarycolor', TokenTypes.COLOR, '{colors.{primary}.500}'),
  makeToken('thatnestedprimarycolor', TokenTypes.COLOR, '{colors.{nestedprimary}.500}'),
  makeToken('numerictext-1', TokenTypes.TEXT, '003e78'),
  makeToken('numerictext-2', TokenTypes.TEXT, '000000'),
  makeToken('numerictext-3', TokenTypes.TEXT, '001000'),
  makeToken('numerictext-4', TokenTypes.TEXT, '06e455'),
  makeToken('numerictext-5', TokenTypes.TEXT, '013456'),
  makeToken('numerictext-6', TokenTypes.TEXT, '000001'),
  makeToken('pure-numeric', TokenTypes.DIMENSION, '0'),
  makeToken('typography.font-family.resolved', TokenTypes.TYPOGRAPHY, { ...resolvedTypographyFontFamilyToken }),
  {
    name: 'typography.font-family.resolved.reference',
    value: '{typography.font-family.resolved}',
  },
];

const nestedTokens = [
  {
    internal_Parent: 'b',
    name: 'tertiary',
    type: 'typography',
    value: '{secondary}',
  },
  {
    internal_Parent: 'a',
    name: 'original',
    type: 'typography',
    value: {
      fontFamily: 'ABeeZee',
      fontSize: '50',
    },
  },
  {
    internal_Parent: 'a',
    name: 'secondary',
    type: 'typography',
    value: '{original}',
  },
];

const output = [
  {
    name: 'foo',
    rawValue: 3,
    value: 3,
  },
  {
    name: 'bar',
    rawValue: '{foo}',
    value: 3,
  },
  {
    failedToResolve: true,
    name: 'boo',
    rawValue: '{baz}',
    value: '{baz}',
  },
  {
    name: 'math',
    rawValue: '{foo} * 2',
    value: 6,
  },
  {
    failedToResolve: true,
    name: 'mathWrong',
    rawValue: '{foo} * {boo}',
    value: '3 * {baz}',
  },
  {
    name: 'colors.red.500',
    rawValue: '#ff0000',
    value: '#ff0000',
  },
  {
    name: 'opacity.default',
    rawValue: '0.2 + 0.2',
    value: 0.4,
  },
  {
    name: 'opacity.full',
    rawValue: '{opacity.default} + 0.6',
    value: 1,
  },
  {
    name: 'theme.accent.default',
    rawValue: 'rgba({colors.red.500}, 0.5)',
    value: '#ff000080',
  },
  {
    name: 'theme.accent.subtle',
    rawValue: 'rgba({colors.red.500}, {opacity.default})',
    value: '#ff000066',
  },
  {
    name: 'theme.accent.deep',
    rawValue: 'rgba({theme.accent.default}, {opacity.full})',
    value: '#ff0000',
  },
  {
    failedToResolve: true,
    name: 'spacing.xs',
    rawValue: '{spacing.xs}',
    value: '{spacing.xs}',
  },
  {
    ...singleShadowToken,
    name: 'shadow.single',
    rawValue: singleShadowToken.value,
    resolvedValueWithReferences: singleShadowToken.value,
    value: {
      ...singleShadowToken.value,
      color: '#ff0000',
    },
  },
  {
    ...multipleShadowToken,
    name: 'shadow.multiple',
    rawValue: multipleShadowToken.value,
    value: [
      {
        ...multipleShadowToken.value[0],
        color: '#ff000080',
      },
      {
        ...multipleShadowToken.value[1],
        color: '#ff000066',
      },
      {
        ...multipleShadowToken.value[2],
        color: '#000000',
      },
    ],
  },
  {
    name: 'opacity.40',
    rawValue: '40%',
    value: '40%',
  },
  {
    name: 'border-radius.7',
    rawValue: '24px',
    value: '24px',
  },
  {
    name: 'composition.single',
    type: 'composition',
    value: {
      opacity: '40%',
    },
    rawValue: {
      opacity: '{opacity.40}',
    },
    resolvedValueWithReferences: {
      opacity: '{opacity.40}',
    },
  },
  {
    name: 'composition.multiple',
    type: 'composition',
    value: {
      opacity: '40%',
      borderRadius: '24px',
    },
    rawValue: {
      opacity: '{opacity.40}',
      borderRadius: '{border-radius.7}',
    },
    resolvedValueWithReferences: {
      opacity: '{opacity.40}',
      borderRadius: '{border-radius.7}',
    },
  },
  {
    name: 'composition.alias',
    type: 'composition',
    value: {
      fill: '#ff0000',
    },
    rawValue: {
      fill: '{colors.red.500}',
    },
    resolvedValueWithReferences: {
      fill: '{colors.red.500}',
    },
  },
  {
    name: 'size.25',
    rawValue: '2px',
    value: '2px',
  },
  {
    ...resolvedTypographyToken,
    name: 'typography.resolved',
    value: {
      ...resolvedTypographyToken.value,
      fontSize: '2px',
    },
    rawValue: resolvedTypographyToken.value,
    resolvedValueWithReferences: resolvedTypographyToken.value,
  },
  {
    ...unResolvedTypographyToken,
    failedToResolve: true,
    name: 'typography.unResolved',
    rawValue: unResolvedTypographyToken.value,
    resolvedValueWithReferences: unResolvedTypographyToken.value,
    value: unResolvedTypographyToken.value,
  },
  {
    ...unResolvedSingleShadowToken,
    failedToResolve: true,
    name: 'shadow.unResolvedSingle',
    rawValue: unResolvedSingleShadowToken.value,
    resolvedValueWithReferences: unResolvedSingleShadowToken.value,
    value: {
      ...unResolvedSingleShadowToken.value,
    },
  },
  {
    ...unResolvedMultipleShadowToken,
    failedToResolve: true,
    name: 'shadow.unResolvedMultiple',
    rawValue: unResolvedMultipleShadowToken.value,
    resolvedValueWithReferences: unResolvedMultipleShadowToken.value,
    value: [
      {
        ...unResolvedMultipleShadowToken.value[0],
      },
      {
        ...unResolvedMultipleShadowToken.value[1],
        color: '#ff000066',
      },
      {
        ...unResolvedMultipleShadowToken.value[2],
        color: '#000000',
      },
    ],
  },
  {
    ...singleShadowToken,
    description: 'the one with a nested shadow alias',
    name: 'shadow.shadowAlias',
    rawValue: '{shadow.single}',
    resolvedValueWithReferences: singleShadowToken.value,
    value: {
      ...singleShadowToken.value,
      color: '#ff0000',
    },
  },
  {
    ...unResolvedSingleShadowToken,
    failedToResolve: true,
    description: 'the one with a nested shadow alias',
    name: 'shadow.shadowAlias1',
    rawValue: '{shadow.unResolvedSingle}',
    resolvedValueWithReferences: unResolvedSingleShadowToken.value,
    value: {
      ...unResolvedSingleShadowToken.value,
      color: '{colors.blue.500}',
    },
  },
  {
    ...multipleShadowToken,
    description: 'the one with multiple nested shadow alias',
    name: 'shadow.shadowAlias2',
    rawValue: '{shadow.multiple}',
    resolvedValueWithReferences: multipleShadowToken.value,
    value: [
      {
        ...multipleShadowToken.value[0],
        color: '#ff000080',
      },
      {
        ...multipleShadowToken.value[1],
        color: '#ff000066',
      },
      {
        ...multipleShadowToken.value[2],
        color: '#000000',
      },
    ],
  },
  {
    $extensions: {
      'studio.tokens': {
        modify: {
          space: 'srgb',
          type: 'darken',
          value: '0.3',
        },
      },
    },
    description: 'color with modifier',
    name: 'colors.modify',
    rawValue: '#00a2ba',
    type: 'color',
    value: '#007182',
  },
  {
    description: 'color with modifier',
    name: 'colors.white',
    rawValue: '#00a2ba',
    type: 'color',
    value: '#00a2ba',
  },
  {
    $extensions: {
      'studio.tokens': {
        modify: {
          space: 'srgb',
          type: 'darken',
          value: '0.3',
        },
      },
    },
    description: 'color with alias modifier',
    name: 'colors.alias-modify',
    rawValue: '$colors.white',
    type: 'color',
    value: '#007182',
  },
  {
    name: 'typography.all',
    value: {
      fontFamily: 'IBM Plex Sans',
      fontWeight: 'bold',
    },
    rawValue: {
      fontFamily: 'IBM Plex Sans',
      fontWeight: 'bold',
    },
    resolvedValueWithReferences: {
      fontFamily: 'IBM Plex Sans',
      fontWeight: 'bold',
    },
    type: TokenTypes.TYPOGRAPHY,
  },
  resolvedToken('deepreference', TokenTypes.FONT_FAMILIES, 'IBM Plex Sans', '{typography.all.fontFamily}'),
  resolvedToken('colors.lilac.500', TokenTypes.COLOR, '#ff0000', '#ff0000'),
  resolvedToken('primary', TokenTypes.OTHER, 'lilac', 'lilac'),
  resolvedToken('nestedprimary', TokenTypes.OTHER, 'lilac', '{primary}'),
  resolvedToken('thatprimarycolor', TokenTypes.COLOR, '#ff0000', '{colors.{primary}.500}'),
  resolvedToken('thatnestedprimarycolor', TokenTypes.COLOR, '#ff0000', '{colors.{nestedprimary}.500}'),
  resolvedToken('numerictext-1', TokenTypes.TEXT, '003e78', '003e78'),
  resolvedToken('numerictext-2', TokenTypes.TEXT, '000000', '000000'),
  resolvedToken('numerictext-3', TokenTypes.TEXT, '001000', '001000'),
  resolvedToken('numerictext-4', TokenTypes.TEXT, '06e455', '06e455'),
  resolvedToken('numerictext-5', TokenTypes.TEXT, '013456', '013456'),
  resolvedToken('numerictext-6', TokenTypes.TEXT, '000001', '000001'),
  resolvedToken('pure-numeric', TokenTypes.DIMENSION, 0, '0'),
  // Note: This is technically incorrect, but we're doing this because this needs to be shown as failed to resolve. See https://github.com/tokens-studio/figma-plugin/issues/2450
  {
    name: 'typography.font-family.resolved',
    rawValue: {
      type: 'typography',
      value: {
        fontFamily: 'Arial',
      },
    },
    resolvedValueWithReferences: {
      type: 'typography',
      value: {
        fontFamily: 'Arial',
      },
    },
    type: 'typography',
    value: {
      type: 'typography',
      value: {
        fontFamily: 'Arial',
      },
    },
  },
  {
    name: 'typography.font-family.resolved.reference',
    rawValue: '{typography.font-family.resolved}',
    resolvedValueWithReferences: {
      type: 'typography',
      value: {
        fontFamily: 'Arial',
      },
    },
    value: {
      type: 'typography',
      value: {
        fontFamily: 'Arial',
      },
    },
  },
];
describe('resolveTokenValues deep nested', () => {
  it('resolves all values it can resolve', () => {
    const resolvedTokens = defaultTokenResolver.setTokens(tokens);
    expect(resolvedTokens).toEqual(output);
  });

  const deepTokens = [makeToken('1', 'color', '#ff0000')];
  for (let i = 2; i < 1000; i += 1) {
    deepTokens.push(makeToken(`${i}`, 'color', `{${i - 1}}`));
  }

  const deepTokenOutput = deepTokens.map((token) => ({
    ...token,
    rawValue: token.value,
    value: '#ff0000',
  }));

  it('resolves all values it can resolve', () => {
    const start = performance.now();
    const resolvedTokens = defaultTokenResolver.setTokens(deepTokens);
    expect(resolvedTokens).toEqual(deepTokenOutput);
    const end = performance.now();
    expect(end - start).toBeLessThan(500); // Setting to x2 the amount it takes on a test run to cover for variations in performance
  });

  it('resolves zeros correctly', () => {
    const resolvedTokens = defaultTokenResolver.setTokens([makeToken('pure-zero', TokenTypes.DIMENSION, '0')]);
    expect(resolvedTokens).toEqual([
      resolvedToken('pure-zero', TokenTypes.DIMENSION, 0, '0'),
    ]);
  });
});

describe('resolve tokens with multiple nested references', () => {
  it('resolves all multi nested values it can resolve', () => {
    const resolvedTokensOutput = [
      {
        internal_Parent: 'b',
        name: 'tertiary',
        rawValue: '{secondary}',
        resolvedValueWithReferences: {
          fontFamily: 'ABeeZee',
          fontSize: '50',
        },
        type: 'typography',
        value: {
          fontFamily: 'ABeeZee',
          fontSize: 50,
        },
      },
      {
        internal_Parent: 'a',
        name: 'original',
        rawValue: {
          fontFamily: 'ABeeZee',
          fontSize: '50',
        },
        resolvedValueWithReferences: {
          fontFamily: 'ABeeZee',
          fontSize: '50',
        },
        type: 'typography',
        value: {
          fontFamily: 'ABeeZee',
          fontSize: 50,
        },
      },
      {
        internal_Parent: 'a',
        name: 'secondary',
        rawValue: '{original}',
        resolvedValueWithReferences: {
          fontFamily: 'ABeeZee',
          fontSize: '50',
        },
        type: 'typography',
        value: {
          fontFamily: 'ABeeZee',
          fontSize: 50,
        },
      },
    ];

    const resolvedTokens = defaultTokenResolver.setTokens(nestedTokens);
    expect(resolvedTokens).toEqual(resolvedTokensOutput);
  });
});
