import { TokenTypes } from '@/constants/TokenTypes';
import { createTokensObject, transformName, appendTypeToToken } from './createTokenObj';

const baseTokens = {
  input: [
    {
      id: '123', type: TokenTypes.COLOR, description: 'some color', name: 'global.colors.gray.500', value: '#ff0000',
    },
    {
      id: '123', type: TokenTypes.COLOR, description: 'some color', name: 'global.colors.gray.400', value: '#ff0000',
    },
    {
      id: '123',
      type: TokenTypes.COLOR,
      description: 'some color',
      name: 'theme.colors.interaction.background.default',
      value: '#ff0000',
    },
    {
      id: '123',
      type: TokenTypes.COLOR,
      description: 'some color',
      name: 'global.colors.gray.50',
      value: '#ff0000',
    },
    {
      id: '123', type: TokenTypes.ASSET, description: 'some assets', name: 'global.assets.image', value: 'http://image.png',
    },
    {
      id: '123', type: TokenTypes.OTHER, description: 'some other components', name: 'components.button', value: '{composition.action.button}',
    },
  ],
  output: {
    asset: {
      values: {
        global: {
          assets: {
            image: {
              id: '123',
              type: 'asset',
              description: 'some assets',
              name: 'global.assets.image',
              value: 'http://image.png',
            },
          },
        },
      },
    },
    color: {
      values: {
        global: {
          colors: {
            gray: {
              50: {
                id: '123',
                type: 'color',
                description: 'some color',
                name: 'global.colors.gray.50',
                value: '#ff0000',
              },
              400: {
                id: '123',
                type: 'color',
                description: 'some color',
                name: 'global.colors.gray.400',
                value: '#ff0000',
              },
              500: {
                id: '123',
                type: 'color',
                description: 'some color',
                name: 'global.colors.gray.500',
                value: '#ff0000',
              },
            },
          },
        },
        theme: {
          colors: {
            interaction: {
              background: {
                default: {
                  id: '123',
                  type: 'color',
                  description: 'some color',
                  name: 'theme.colors.interaction.background.default',
                  value: '#ff0000',
                },
              },
            },
          },
        },
      },
    },
    other: {
      values: {
        components: {
          button: {
            description: 'some other components',
            id: '123',
            name: 'components.button',
            type: 'other',
            value: '{composition.action.button}',
          },
        },
      },
    },
  },
};

describe('createTokenObj', () => {
  it('creates a token object', () => expect(createTokensObject(baseTokens.input)).toEqual(baseTokens.output));

  it('should transform name', () => {
    const tokenNames = [
      {
        input: 'color',
        output: 'color',
      },
      {
        input: 'colors',
        output: 'color',
      },
      {
        input: 'space',
        output: 'spacing',
      },
      {
        input: 'spacing',
        output: 'spacing',
      },
      {
        input: 'size',
        output: 'sizing',
      },
      {
        input: 'sizing',
        output: 'sizing',
      },
      {
        input: 'boxShadow',
        output: 'boxShadow',
      },
      {
        input: 'borderRadius',
        output: 'borderRadius',
      },
      {
        input: 'borderWidth',
        output: 'borderWidth',
      },
      {
        input: 'opacity',
        output: 'opacity',
      },
      {
        input: 'fontFamilies',
        output: 'fontFamilies',
      },
      {
        input: 'fontWeights',
        output: 'fontWeights',
      },
      {
        input: 'fontSizes',
        output: 'fontSizes',
      },
      {
        input: 'lineHeights',
        output: 'lineHeights',
      },
      {
        input: 'typography',
        output: 'typography',
      },
      {
        input: 'letterSpacing',
        output: 'letterSpacing',
      },
      {
        input: 'paragraphSpacing',
        output: 'paragraphSpacing',
      },
      {
        input: 'composition',
        output: 'composition',
      },
      {
        input: 'border',
        output: 'border',
      },
      {
        input: 'asset',
        output: 'asset',
      },
      {
        input: 'button',
        output: 'other',
      },
    ];
    tokenNames.forEach((tokenName) => {
      expect(transformName(tokenName.input)).toEqual(tokenName.output);
    });
  });

  it('should append type to token', () => {
    const INPUT_TOKENS = [
      {
        id: '123',
        description: 'some description',
        name: 'global.colors.red',
        value: '#ff0000',
        type: TokenTypes.COLOR,
      },
      {
        id: '123',
        description: 'some description',
        name: 'global.spacing.small',
        value: '8px',
        type: TokenTypes.SPACING,
      },
      {
        id: '123',
        description: 'some description',
        name: 'global.fontSizes.medium',
        value: '16px',
        type: TokenTypes.FONT_SIZES,
      },
    ];

    const RESULT_TOKENS = [
      {
        id: '123',
        description: 'some description',
        name: 'global.colors.red',
        value: '#ff0000',
        type: 'color',
      },
      {
        id: '123',
        description: 'some description',
        name: 'global.spacing.small',
        value: '8px',
        type: 'spacing',
      },
      {
        id: '123',
        description: 'some description',
        name: 'global.fontSizes.medium',
        value: '16px',
        type: 'fontSizes',
      },
    ];

    const result = INPUT_TOKENS.map((token) => appendTypeToToken(token));
    expect(result).toEqual(RESULT_TOKENS);
  });

  it('preserves original token object references for React.memo stability', () => {
    const result = createTokensObject(baseTokens.input);
    const gray500 = (result.color?.values as any).global.colors.gray['500'];
    expect(gray500).toBe(baseTokens.input[0]);
  });

  it('replaces duplicate token entries without inheriting fields from earlier tokens', () => {
    const first = Object.freeze({
      name: 'a.b',
      value: '1',
      description: 'first',
      type: TokenTypes.OTHER,
    });
    const second = Object.freeze({
      name: 'a.b',
      value: '2',
      type: TokenTypes.OTHER,
    });

    const result = createTokensObject([first, second]);
    const leaf = (result.other?.values as any).a.b;
    expect(leaf).toBe(second);
    expect(leaf).toEqual({
      name: 'a.b',
      value: '2',
      type: TokenTypes.OTHER,
    });
    expect('description' in leaf).toBe(false);
  });

  it('preserves immutability on prefix-colliding token paths without mutating inputs', () => {
    const parentToken = Object.freeze({
      name: 'color.brand',
      value: '#ff0000',
      description: 'first',
      type: TokenTypes.COLOR,
    });
    const replacementParent = Object.freeze({
      name: 'color.brand',
      value: '#00ff00',
      type: TokenTypes.COLOR,
    });
    const childToken = Object.freeze({
      name: 'color.brand.hover',
      value: '#cc0000',
      type: TokenTypes.COLOR,
    });

    const forward = createTokensObject([parentToken, childToken]);
    expect((forward.color?.values as any).color.brand.value).toBe('#ff0000');
    expect((forward.color?.values as any).color.brand.hover).toBe(childToken);
    expect('hover' in parentToken).toBe(false);

    const reverse = createTokensObject([childToken, parentToken]);
    expect((reverse.color?.values as any).color.brand.value).toBe('#ff0000');
    expect((reverse.color?.values as any).color.brand.hover).toBe(childToken);

    // Duplicate parent after child-before-parent replaces parent fields without inheriting description while preserving children
    const childThenDuplicateParent = createTokensObject([childToken, parentToken, replacementParent]);
    const brandReverseDup = (childThenDuplicateParent.color?.values as any).color.brand;
    expect(brandReverseDup.value).toBe('#00ff00');
    expect('description' in brandReverseDup).toBe(false);
    expect(brandReverseDup.hover).toBe(childToken);

    // Duplicate parent after parent-before-child also drops earlier parent fields while preserving children
    const parentChildThenDuplicateParent = createTokensObject([parentToken, childToken, replacementParent]);
    const brandForwardDup = (parentChildThenDuplicateParent.color?.values as any).color.brand;
    expect(brandForwardDup.value).toBe('#00ff00');
    expect('description' in brandForwardDup).toBe(false);
    expect(brandForwardDup.hover).toBe(childToken);

    // Child key colliding with an own property on the parent token does not leak stale parent values on later replacement
    const collidingChild = Object.freeze({
      name: 'color.brand.description',
      value: '#111111',
      type: TokenTypes.COLOR,
    });
    const collidingResult = createTokensObject([collidingChild, parentToken, replacementParent]);
    const brandColliding = (collidingResult.color?.values as any).color.brand;
    expect(brandColliding.value).toBe('#00ff00');
    expect('description' in brandColliding).toBe(false);
  });

  it('filters tokens by substring, regex, and invalid regex safely', () => {
    const bySubstring = createTokensObject(baseTokens.input, 'gray');
    expect(Object.keys(bySubstring)).toEqual(['color']);
    expect(Object.keys((bySubstring.color?.values as any).global.colors.gray)).toEqual(['50', '400', '500']);

    const byRegex = createTokensObject(baseTokens.input, 'gray\\.(4|5)00');
    expect(Object.keys((byRegex.color?.values as any).global.colors.gray)).toEqual(['400', '500']);

    const withBracket = [
      { name: 'color.[special]', value: '#fff', type: TokenTypes.COLOR },
      { name: 'color.normal', value: '#000', type: TokenTypes.COLOR },
    ];
    const byInvalidRegex = createTokensObject(withBracket, '[');
    expect((byInvalidRegex.color?.values as any).color['[special]']).toBe(withBracket[0]);
    expect((byInvalidRegex.color?.values as any).color.normal).toBeUndefined();
  });

  it('skips tokens without a string name without crashing', () => {
    const nameless = [{ value: '#ff0000', type: TokenTypes.COLOR }] as any;
    expect(createTokensObject(nameless)).toEqual({});
    expect(createTokensObject(nameless, 'red')).toEqual({});

    const mixed = [
      { value: '#ff0000', type: TokenTypes.COLOR },
      { name: null, value: '#00ff00', type: TokenTypes.COLOR },
      { name: 'color.valid', value: '#0000ff', type: TokenTypes.COLOR },
      { name: '__proto__', value: '#123456', type: TokenTypes.COLOR },
    ] as any;
    const result = createTokensObject(mixed);
    expect((result.color?.values as any).color.valid).toBe(mixed[2]);
  });

  it('never attaches children under reserved token field names on a token leaf in either order', () => {
    const textToken = Object.freeze({
      name: 'text',
      value: '#111111',
      type: TokenTypes.COLOR,
    });
    const textDescriptionChild = Object.freeze({
      name: 'text.description',
      value: '#222222',
      type: TokenTypes.COLOR,
    });
    const textHoverChild = Object.freeze({
      name: 'text.hover',
      value: '#333333',
      type: TokenTypes.COLOR,
    });

    // Parent first: inserting text.description must not overwrite text.description with a child token object
    const parentFirst = createTokensObject([textToken, textDescriptionChild]);
    const leafParentFirst = (parentFirst.color?.values as any).text;
    expect(leafParentFirst).toBe(textToken);
    expect('description' in leafParentFirst).toBe(false);

    // Child first: inserting text after text.description must not copy description onto text
    const childFirst = createTokensObject([textDescriptionChild, textToken]);
    const leafChildFirst = (childFirst.color?.values as any).text;
    expect(leafChildFirst).toBe(textToken);
    expect('description' in leafChildFirst).toBe(false);

    // Mixed children (reserved + non-reserved): non-reserved child is preserved, reserved field is skipped
    const mixedChildFirst = createTokensObject([textDescriptionChild, textHoverChild, textToken]);
    const leafMixedChildFirst = (mixedChildFirst.color?.values as any).text;
    expect(leafMixedChildFirst.value).toBe('#111111');
    expect(leafMixedChildFirst.hover).toBe(textHoverChild);
    expect('description' in leafMixedChildFirst).toBe(false);

    // Parent then non-reserved child then reserved child: cloned token leaf still rejects reserved field
    const parentHoverDesc = createTokensObject([textToken, textHoverChild, textDescriptionChild]);
    const leafParentHoverDesc = (parentHoverDesc.color?.values as any).text;
    expect(leafParentHoverDesc.value).toBe('#111111');
    expect(leafParentHoverDesc.hover).toBe(textHoverChild);
    expect('description' in leafParentHoverDesc).toBe(false);

    // A normal group named text with child text.description (no text token) still works
    const groupOnly = createTokensObject([textDescriptionChild]);
    expect((groupOnly.color?.values as any).text.description).toBe(textDescriptionChild);
  });

  it('never mutates stored nested objects on tokens when colliding paths exist', () => {
    const headingValue = Object.freeze({
      fontFamily: 'Inter',
      fontSize: '24',
    });
    const headingToken = Object.freeze({
      name: 'heading',
      type: TokenTypes.TYPOGRAPHY,
      value: headingValue,
    });
    const collidingValueChild = Object.freeze({
      name: 'heading.value.sm',
      type: TokenTypes.TYPOGRAPHY,
      value: { fontFamily: 'Inter', fontSize: '14' },
    });

    const parentFirst = createTokensObject([headingToken, collidingValueChild]);
    expect((parentFirst.typography?.values as any).heading).toBe(headingToken);
    expect(headingValue).toEqual({ fontFamily: 'Inter', fontSize: '24' });
    expect('sm' in headingValue).toBe(false);

    const childFirst = createTokensObject([collidingValueChild, headingToken]);
    expect((childFirst.typography?.values as any).heading).toBe(headingToken);
    expect(headingValue).toEqual({ fontFamily: 'Inter', fontSize: '24' });
    expect('sm' in headingValue).toBe(false);

    // Also verifies shallow-cloning of non-reserved nested objects not allocated by this build
    const nestedExtra = Object.freeze({ existing: 'keep' });
    const tokenWithNestedObject = Object.freeze({
      name: 'heading',
      type: TokenTypes.TYPOGRAPHY,
      value: headingValue,
      extra: nestedExtra,
    });
    const collidingExtraChild = Object.freeze({
      name: 'heading.extra.sm',
      type: TokenTypes.TYPOGRAPHY,
      value: { fontFamily: 'Inter', fontSize: '14' },
    });

    const nestedResult = createTokensObject([tokenWithNestedObject as any, collidingExtraChild]);
    expect((nestedResult.typography?.values as any).heading.extra.sm).toBe(collidingExtraChild);
    expect((nestedResult.typography?.values as any).heading.extra.existing).toBe('keep');
    expect('sm' in nestedExtra).toBe(false);
  });
});
