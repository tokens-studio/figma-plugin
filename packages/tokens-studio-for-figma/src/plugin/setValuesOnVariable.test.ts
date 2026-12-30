import { mockCreateVariable } from '../../tests/__mocks__/figmaMock';
import { SingleToken } from '@/types/tokens';
import setValuesOnVariable from './setValuesOnVariable';
import { TokenTypes } from '@/constants/TokenTypes';

const baseFontSize = '16px';

// TODO: A lot of these tests could be rearranged and grouped follow the order of logic of each file, to see better what happy / sad paths are being covered.

describe('SetValuesOnVariable', () => {
  const mockSetValueForMode = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockCreateVariable.mockImplementation((name, collection, type) => ({
      id: `VariableID:${Date.now()}`,
      key: `key-${Date.now()}`,
      name,
      resolvedType: type,
      description: '',
      variableCollectionId: collection.id,
      valuesByMode: {},
      setValueForMode: jest.fn(),
      remove: jest.fn(),
    }));
  });
  const variablesInFigma = [
    {
      id: 'VariableID:309:16431',
      key: '123',
      name: 'button/primary/borderRadius',
      setValueForMode: mockSetValueForMode,
      valuesByMode: {
        309: 16,
      },
    } as unknown as Variable,
    {
      id: 'VariableID:309:16432',
      key: '124',
      name: 'button/primary/height',
      setValueForMode: mockSetValueForMode,
      valuesByMode: {
        309: 32,
      },
    } as unknown as Variable,
    {
      id: 'VariableID:309:16435',
      key: '125',
      name: 'colors/black',
      setValueForMode: mockSetValueForMode,
      valuesByMode: {
        309: {
          r: 0,
          g: 0,
          b: 0,
          a: 1,
        },
      },
    } as unknown as Variable,
    {
      id: 'VariableID:309:16436',
      key: '126',
      name: 'colors/accent',
      setValueForMode: mockSetValueForMode,
      valuesByMode: {
        309: {
          r: 0,
          g: 0,
          b: 0,
          a: 1,
        },
      },
    } as unknown as Variable,
    {
      id: 'VariableID:309:16437',
      key: '127',
      name: 'text/string',
      setValueForMode: mockSetValueForMode,
      valuesByMode: {
        309: 'foobar',
      },
    } as unknown as Variable,
    {
      id: 'VariableID:309:16438',
      key: '128',
      name: 'text/stringChanged',
      setValueForMode: mockSetValueForMode,
      valuesByMode: {
        309: 'foobar',
      },
    } as unknown as Variable,
    {
      id: 'VariableID:309:16439',
      key: '129',
      name: 'boolean/true',
      setValueForMode: mockSetValueForMode,
      valuesByMode: {
        309: true,
      },
    } as unknown as Variable,
    {
      id: 'VariableID:309:16440',
      key: '130',
      name: 'boolean/false',
      setValueForMode: mockSetValueForMode,
      valuesByMode: {
        309: false,
      },
    } as unknown as Variable,
  ] as Variable[];
  const mode = '309';
  const collection = {
    id: 'VariableCollectionId:309:16430',
  } as VariableCollection;
  it('when there is a variable which is connected to the token, we only update the value if it has changed, but not for others', async () => {
    const tokens = [
      {
        name: 'button.primary.borderRadius',
        path: 'button/primary/borderRadius',
        rawValue: '{accent.default}',
        value: '8',
        type: TokenTypes.BORDER_RADIUS,
        variableId: '123',
      },
      {
        name: 'button.primary.height',
        path: 'button/primary/height',
        rawValue: '32',
        value: '32',
        type: TokenTypes.SIZING,
        variableId: '124',
      },
      {
        name: 'colors.black',
        path: 'colors/black',
        rawValue: '#000000',
        value: '#000000',
        type: TokenTypes.COLOR,
        variableId: '125',
      },
      {
        name: 'colors.accent',
        path: 'colors/accent',
        rawValue: '#ff0000',
        value: '#ff0000',
        type: TokenTypes.COLOR,
        variableId: '126',
      },
      {
        name: 'text.string',
        path: 'text/string',
        rawValue: 'foobar',
        value: 'foobar',
        type: TokenTypes.TEXT,
        variableId: '127',
      },
      {
        name: 'text.stringChanged',
        path: 'text/stringChanged',
        rawValue: 'foobarX',
        value: 'foobarX',
        type: TokenTypes.TEXT,
        variableId: '128',
      },
      {
        name: 'boolean.true',
        path: 'boolean/true',
        rawValue: 'true',
        value: 'true',
        type: TokenTypes.BOOLEAN,
        variableId: '129',
      },
      {
        name: 'boolean.false',
        path: 'boolean/false',
        rawValue: 'true',
        value: 'true',
        type: TokenTypes.BOOLEAN,
        variableId: '130',
      },
    ] as SingleToken<true, { path: string, variableId: string }>[];
    await setValuesOnVariable(variablesInFigma, tokens, collection, mode, baseFontSize);
    // Check that the right values are called (only those that were changed)
    expect(mockSetValueForMode).toHaveBeenCalledWith(mode, 8);
    expect(mockSetValueForMode).toHaveBeenCalledWith(mode, {
      r: 1, g: 0, b: 0, a: 1,
    });
    expect(mockSetValueForMode).toHaveBeenCalledWith(mode, 'foobarX');
    expect(mockSetValueForMode).toHaveBeenCalledWith(mode, true);
    // Check that its only called for the right items (4 changed, 4 kept the same values)
    expect(mockSetValueForMode).toHaveBeenCalledTimes(4);
  });

  it('does not match a same-named variable from a different collection when caller passes an unfiltered list', async () => {
    // Regression guard: variablesByName inside setValuesOnVariable must be scoped
    // to the target collection, or a token would silently resolve to a namesake
    // in another collection and overwrite it.
    const setValueForModeForeign = jest.fn();
    const setValueForModeLocal = jest.fn();
    const foreignCollectionVariable = {
      id: 'VariableID:999:1',
      key: 'foreign-key',
      name: 'button/primary/width',
      variableCollectionId: 'VariableCollectionId:999:foreign',
      setValueForMode: setValueForModeForeign,
      valuesByMode: {},
    } as unknown as Variable;
    const localCollectionVariable = {
      id: 'VariableID:309:99',
      key: 'local-key',
      name: 'button/primary/width',
      variableCollectionId: collection.id,
      setValueForMode: setValueForModeLocal,
      valuesByMode: {},
    } as unknown as Variable;
    const mixed = [foreignCollectionVariable, localCollectionVariable] as Variable[];
    const tokens = [
      {
        name: 'button.primary.width',
        path: 'button/primary/width',
        rawValue: 16,
        value: '16',
        type: TokenTypes.SIZING,
      },
    ] as SingleToken<true, { path: string, variableId: string }>[];

    await setValuesOnVariable(mixed, tokens, collection, mode, baseFontSize);

    expect(setValueForModeForeign).not.toHaveBeenCalled();
    expect(mockCreateVariable).not.toHaveBeenCalled();
    expect(setValueForModeLocal).toHaveBeenCalled();
  });

  it('should create a new variable when there is no variable which is connected to the token', async () => {
    const tokens = [
      {
        name: 'button.primary.width',
        path: 'button/primary/width',
        rawValue: '{accent.onAccent}',
        value: '16',
        type: TokenTypes.SIZING,
      },
    ] as SingleToken<true, { path: string, variableId: string }>[];
    await setValuesOnVariable(variablesInFigma, tokens, collection, mode, baseFontSize);
    expect(mockCreateVariable).toHaveBeenCalledWith('button/primary/width', collection, 'FLOAT');
  });

  it('should rename variable if name and path differ and shouldRename is given', async () => {
    const tokens = [
      {
        name: 'button.primary.height',
        path: 'button/primary/height',
        rawValue: 16,
        value: '16',
        type: TokenTypes.NUMBER,
        variableId: '123',
      },
    ];
    const result = await setValuesOnVariable(variablesInFigma, tokens as any, collection, mode, baseFontSize, true);
    expect(result.renamedVariableKeys).toEqual(['123']);
    expect(variablesInFigma[0].name).toEqual('button/primary/height');
    expect(mockCreateVariable).not.toHaveBeenCalled();
  });

  it('should apply fontWeight token with numeric value', async () => {
    const tokens = [{
      name: 'global.fontWeight',
      path: 'global/fontWeight',
      value: 300,
      rawValue: 300,
      type: TokenTypes.FONT_WEIGHTS,
      variableId: '1234',
    }];
    await setValuesOnVariable(variablesInFigma, tokens as any, collection, mode, baseFontSize);
    expect(mockCreateVariable).toHaveBeenCalledWith('global/fontWeight', collection, 'FLOAT');
  });

  it('should apply fontWeight token with string value and FONT_STYLE scope', async () => {
    const mockSetValueForModeLocal = jest.fn();
    const testStringVariable = {
      id: 'VariableID:stringfw:1',
      key: 'stringfw-key-1',
      name: 'global/fontWeightStr',
      resolvedType: 'STRING',
      description: '',
      variableCollectionId: collection.id,
      valuesByMode: { 309: 'Regular' },
      scopes: ['ALL_SCOPES'] as VariableScope[],
      setValueForMode: mockSetValueForModeLocal,
      setVariableCodeSyntax: jest.fn(),
      remove: jest.fn(),
    } as unknown as Variable;

    const tokens = [{
      name: 'global.fontWeightStr',
      path: 'global/fontWeightStr',
      value: 'Bold',
      rawValue: 'Bold',
      type: TokenTypes.FONT_WEIGHTS,
      variableId: 'stringfw-key-1',
    }];

    await setValuesOnVariable([testStringVariable], tokens as any, collection, mode, baseFontSize);
    expect(testStringVariable.scopes).toEqual(['FONT_STYLE']);
    expect(mockSetValueForModeLocal).toHaveBeenCalledWith(mode, 'Bold');
  });

  describe('Variable Scopes and Code Syntax Updates', () => {
    const mockSetVariableCodeSyntax = jest.fn();
    let testVariable: Variable;

    beforeEach(() => {
      jest.clearAllMocks();
      testVariable = {
        id: 'VariableID:test:1',
        key: 'test-key-1',
        name: 'test/variable',
        resolvedType: 'FLOAT',
        description: '',
        variableCollectionId: collection.id,
        valuesByMode: { 309: 16 },
        scopes: ['ALL_SCOPES'] as VariableScope[],
        setValueForMode: mockSetValueForMode,
        setVariableCodeSyntax: mockSetVariableCodeSyntax,
        remove: jest.fn(),
      } as unknown as Variable;
    });

    it('should update scopes with value change', async () => {
      const tokens = [{
        name: 'test.variable',
        path: 'test/variable',
        rawValue: '24',
        value: '24',
        type: TokenTypes.SIZING,
        variableId: 'test-key-1',
        $extensions: {
          'com.figma.scopes': ['CORNER_RADIUS'],
        },
      }] as SingleToken<true, { path: string; variableId: string }>[];

      await setValuesOnVariable([testVariable], tokens, collection, mode, baseFontSize);

      // Verify scopes were updated
      expect(testVariable.scopes).toEqual(['CORNER_RADIUS']);
      // Verify value was updated
      expect(mockSetValueForMode).toHaveBeenCalledWith(mode, 24);
    });

    it('should update scopes to empty array when NONE is passed', async () => {
      const tokens = [{
        name: 'test.variable',
        path: 'test/variable',
        rawValue: '24',
        value: '24',
        type: TokenTypes.SIZING,
        variableId: 'test-key-1',
        $extensions: {
          'com.figma.scopes': ['NONE'],
        },
      }] as SingleToken<true, { path: string; variableId: string }>[];

      await setValuesOnVariable([testVariable], tokens, collection, mode, baseFontSize);

      // Verify scopes were updated to empty array (meaning no scopes selected in Figma)
      expect(testVariable.scopes).toEqual([]);
      expect(mockSetValueForMode).toHaveBeenCalledWith(mode, 24);
    });

    it('should update codeSyntax with value change', async () => {
      const colorVariable = {
        ...testVariable,
        resolvedType: 'COLOR',
        valuesByMode: {
          309: {
            r: 0, g: 0, b: 0, a: 1,
          },
        },
      } as unknown as Variable;

      const tokens = [{
        name: 'test.variable',
        path: 'test/variable',
        rawValue: '#ff0000',
        value: '#ff0000',
        type: TokenTypes.COLOR,
        variableId: 'test-key-1',
        $extensions: {
          'com.figma.codeSyntax': {
            Web: 'red',
            iOS: 'UIColor.red',
          },
        },
      }] as SingleToken<true, { path: string; variableId: string }>[];

      await setValuesOnVariable([colorVariable], tokens, collection, mode, baseFontSize);

      // Verify codeSyntax was set
      expect(mockSetVariableCodeSyntax).toHaveBeenCalledWith('WEB', 'red');
      expect(mockSetVariableCodeSyntax).toHaveBeenCalledWith('iOS', 'UIColor.red');
      // Verify value was updated to new color
      expect(mockSetValueForMode).toHaveBeenCalledWith(mode, {
        r: 1, g: 0, b: 0, a: 1,
      });
    });

    it('should update codeSyntax with uppercase keys', async () => {
      const colorVariable = {
        ...testVariable,
        resolvedType: 'COLOR',
        valuesByMode: {
          309: {
            r: 0, g: 0, b: 0, a: 1,
          },
        },
      } as unknown as Variable;

      const tokens = [{
        name: 'test.variable',
        path: 'test/variable',
        rawValue: '#ff0000',
        value: '#ff0000',
        type: TokenTypes.COLOR,
        variableId: 'test-key-1',
        $extensions: {
          'com.figma.codeSyntax': {
            WEB: 'web-syntax-upper',
            ANDROID: 'android-syntax-upper',
            IOS: 'ios-syntax-upper',
          },
        },
      }] as SingleToken<true, { path: string; variableId: string }>[];

      await setValuesOnVariable([colorVariable], tokens, collection, mode, baseFontSize);

      // Verify codeSyntax was set
      expect(mockSetVariableCodeSyntax).toHaveBeenCalledWith('WEB', 'web-syntax-upper');
      expect(mockSetVariableCodeSyntax).toHaveBeenCalledWith('ANDROID', 'android-syntax-upper');
      expect(mockSetVariableCodeSyntax).toHaveBeenCalledWith('iOS', 'ios-syntax-upper');

      // Verify value was updated to new color
      expect(mockSetValueForMode).toHaveBeenCalledWith(mode, {
        r: 1, g: 0, b: 0, a: 1,
      });
    });

    it('should update hiddenFromPublishing with value change', async () => {
      const tokens = [{
        name: 'test.variable',
        path: 'test/variable',
        rawValue: '24',
        value: '24',
        type: TokenTypes.SIZING,
        variableId: 'test-key-1',
        $extensions: {
          'com.figma.hiddenFromPublishing': true,
        },
      }] as SingleToken<true, { path: string; variableId: string }>[];

      await setValuesOnVariable([testVariable], tokens, collection, mode, baseFontSize);

      expect(testVariable.hiddenFromPublishing).toEqual(true);
      expect(mockSetValueForMode).toHaveBeenCalledWith(mode, 24);
    });

    it('should NOT overwrite hiddenFromPublishing when the extension key is absent', async () => {
      // Simulate a variable that already has hiddenFromPublishing set to true in Figma
      testVariable.hiddenFromPublishing = true;
      const tokens = [{
        name: 'test.variable',
        path: 'test/variable',
        rawValue: '24',
        value: '24',
        type: TokenTypes.SIZING,
        variableId: 'test-key-1',
        // No com.figma.hiddenFromPublishing in $extensions — indeterminate state
      }] as SingleToken<true, { path: string; variableId: string }>[];

      await setValuesOnVariable([testVariable], tokens, collection, mode, baseFontSize);

      // hiddenFromPublishing must be left untouched — NOT reset to false
      expect(testVariable.hiddenFromPublishing).toEqual(true);
      expect(mockSetValueForMode).toHaveBeenCalledWith(mode, 24);
    });

    it('should set hiddenFromPublishing to false when extension key is explicitly false', async () => {
      testVariable.hiddenFromPublishing = true;
      const tokens = [{
        name: 'test.variable',
        path: 'test/variable',
        rawValue: '24',
        value: '24',
        type: TokenTypes.SIZING,
        variableId: 'test-key-1',
        $extensions: {
          'com.figma.hiddenFromPublishing': false, // explicitly set to false
        },
      }] as SingleToken<true, { path: string; variableId: string }>[];

      await setValuesOnVariable([testVariable], tokens, collection, mode, baseFontSize);

      expect(testVariable.hiddenFromPublishing).toEqual(false);
      expect(mockSetValueForMode).toHaveBeenCalledWith(mode, 24);
    });

    it('should not stamp hiddenFromPublishing when only scopes change and extension key is absent', async () => {
      // Variable exists in Figma but was never given a hiddenFromPublishing value via token
      // (hiddenFromPublishing is undefined — the indeterminate state)
      const initialHiddenFromPublishing = testVariable.hiddenFromPublishing; // undefined

      const tokens = [{
        name: 'test.variable',
        path: 'test/variable',
        rawValue: '24',
        value: '24',
        type: TokenTypes.SIZING,
        variableId: 'test-key-1',
        $extensions: {
          'com.figma.scopes': ['CORNER_RADIUS'], // only scopes changed — no hiddenFromPublishing key
        },
      }] as SingleToken<true, { path: string; variableId: string }>[];

      await setValuesOnVariable([testVariable], tokens, collection, mode, baseFontSize);

      // Scopes should have been updated
      expect(testVariable.scopes).toEqual(['CORNER_RADIUS']);
      // hiddenFromPublishing must remain exactly as it was — NOT set to false
      expect(testVariable.hiddenFromPublishing).toEqual(initialHiddenFromPublishing);
      expect(mockSetValueForMode).toHaveBeenCalledWith(mode, 24);
    });

    it('should not update when scopes remain the same', async () => {
      testVariable.scopes = ['WIDTH_HEIGHT', 'GAP'] as VariableScope[];

      const tokens = [{
        name: 'test.variable',
        path: 'test/variable',
        rawValue: '16',
        value: '16',
        type: TokenTypes.SIZING,
        variableId: 'test-key-1',
        $extensions: {
          'com.figma.scopes': ['WIDTH_HEIGHT', 'GAP'], // Same as current
        },
      }] as SingleToken<true, { path: string; variableId: string }>[];

      await setValuesOnVariable([testVariable], tokens, collection, mode, baseFontSize);

      // Scopes should remain the same
      expect(testVariable.scopes).toEqual(['WIDTH_HEIGHT', 'GAP']);
      // Value setter should NOT be called since value and metadata haven't changed
      expect(mockSetValueForMode).not.toHaveBeenCalled();
    });

    it('should remove codeSyntax when it is cleared in token extensions', async () => {
      (testVariable as any).codeSyntax = {
        WEB: 'oldWebCode',
        ANDROID: 'oldAndroidCode',
      };
      const mockRemoveVariableCodeSyntax = jest.fn();
      (testVariable as any).removeVariableCodeSyntax = mockRemoveVariableCodeSyntax;

      const tokens = [{
        name: 'test.variable',
        path: 'test/variable',
        rawValue: '16',
        value: '16',
        type: TokenTypes.SIZING,
        variableId: 'test-key-1',
        $extensions: {
          'com.figma.codeSyntax': {
            Web: '', // Cleared
            Android: undefined, // Also cleared
            iOS: 'newIOSCode', // Added
          },
        },
      }] as SingleToken<true, { path: string; variableId: string }>[];

      await setValuesOnVariable([testVariable], tokens, collection, mode, baseFontSize);

      // Verify removal calls
      expect(mockRemoveVariableCodeSyntax).toHaveBeenCalledWith('WEB');
      // Android: undefined in token means SKIP (for aggregation), so NOT called
      expect(mockRemoveVariableCodeSyntax).not.toHaveBeenCalledWith('ANDROID');
      // Verify set call
      expect(mockSetVariableCodeSyntax).toHaveBeenCalledWith('iOS', 'newIOSCode');
    });

    it('should preserve codeSyntax when providedPlatformsByVariable indicates it is provided elsewhere', async () => {
      // Setup current syntax
      (testVariable as any).codeSyntax = {
        WEB: 'preservedWebCode',
      };
      const mockRemoveVariableCodeSyntax = jest.fn();
      (testVariable as any).removeVariableCodeSyntax = mockRemoveVariableCodeSyntax;

      const tokens = [{
        name: 'test.variable',
        path: 'test/variable',
        rawValue: '16',
        value: '16',
        type: TokenTypes.SIZING,
        variableId: 'test-key-1',
        $extensions: {
          'com.figma.codeSyntax': {
            Android: 'androidCode',
          },
        },
      }] as SingleToken<true, { path: string; variableId: string }>[];

      const providedPlatformsByVariable = {
        'test.variable': new Set(['web', 'android']),
      };

      await setValuesOnVariable([testVariable], tokens, collection, mode, baseFontSize, false, null, {}, providedPlatformsByVariable);

      // Web should NOT be removed because it's in providedPlatformsByVariable
      expect(mockRemoveVariableCodeSyntax).not.toHaveBeenCalledWith('WEB');
      // Android should be set
      expect(mockSetVariableCodeSyntax).toHaveBeenCalledWith('ANDROID', 'androidCode');
    });

    it('should purge codeSyntax when NOT in providedPlatformsByVariable', async () => {
      // Setup current syntax
      (testVariable as any).codeSyntax = {
        WEB: 'oldWebCode',
      };
      const mockRemoveVariableCodeSyntax = jest.fn();
      (testVariable as any).removeVariableCodeSyntax = mockRemoveVariableCodeSyntax;

      const tokens = [{
        name: 'test.variable',
        path: 'test/variable',
        rawValue: '16',
        value: '16',
        type: TokenTypes.SIZING,
        variableId: 'test-key-1',
        $extensions: {
          'com.figma.codeSyntax': {
            Android: 'androidCode',
          },
        },
      }] as SingleToken<true, { path: string; variableId: string }>[];

      const providedPlatformsByVariable = {
        'test.variable': new Set(['android']), // Web is missing!
      };

      await setValuesOnVariable([testVariable], tokens, collection, mode, baseFontSize, false, null, {}, providedPlatformsByVariable);

      // Web SHOULD be removed
      expect(mockRemoveVariableCodeSyntax).toHaveBeenCalledWith('WEB');
      // Android should be set
      expect(mockSetVariableCodeSyntax).toHaveBeenCalledWith('ANDROID', 'androidCode');
    });
  });

  describe('Extended collections: willBeAliased fallback', () => {
    const PARENT_MODE = 'parent-mode';
    const CHILD_MODE = 'child-composite-mode';
    const PARENT_COLL_ID = 'parent-coll';
    const CHILD_COLL_ID = 'child-coll';

    const childCollection = {
      id: CHILD_COLL_ID,
      isExtension: true,
      parentVariableCollectionId: PARENT_COLL_ID,
      modes: [{ name: 'Light', modeId: CHILD_MODE, parentModeId: PARENT_MODE }],
    } as unknown as VariableCollection;

    const mockSetValue = jest.fn();

    const makeVariable = (name: string, key: string) => ({
      id: `VarID:${key}`,
      key,
      name,
      resolvedType: 'COLOR',
      description: '',
      variableCollectionId: PARENT_COLL_ID,
      valuesByMode: {
        [PARENT_MODE]: {
          r: 0, g: 0, b: 0, a: 1,
        },
      } as Record<string, unknown>,
      scopes: [] as VariableScope[],
      setValueForMode: mockSetValue,
      setVariableCodeSyntax: jest.fn(),
      removeVariableCodeSyntax: jest.fn(),
    }) as unknown as Variable;

    beforeEach(() => {
      mockSetValue.mockClear();
    });

    it('writes resolved value when reference target has no variable (willBeAliased=false)', async () => {
      // fg/default references {colors.red} but colors/red does NOT exist as a variable
      const fgDefault = makeVariable('fg/default', 'fg-key');
      const variables = [fgDefault];

      const tokens = [{
        name: 'fg.default',
        path: 'fg/default',
        rawValue: '{colors.red}',
        value: '#ff0000',
        type: TokenTypes.COLOR,
        variableId: 'fg-key',
      }] as SingleToken<true, { path: string; variableId: string }>[];

      await setValuesOnVariable(
        variables,
        tokens,
        childCollection,
        CHILD_MODE,
        baseFontSize,
        false,
        null,
        undefined,
        undefined,
        true,
      );

      // Raw color should be written since reference target doesn't exist
      expect(mockSetValue).toHaveBeenCalledWith(CHILD_MODE, {
        r: 1, g: 0, b: 0, a: 1,
      });
    });

    it('skips raw write and queues reference candidate when target variable exists (willBeAliased=true)', async () => {
      // fg/default references {accent.default} and accent/default DOES exist
      const fgDefault = makeVariable('fg/default', 'fg-key');
      const accentDefault = makeVariable('accent/default', 'accent-key');
      const variables = [fgDefault, accentDefault];

      const tokens = [{
        name: 'fg.default',
        path: 'fg/default',
        rawValue: '{accent.default}',
        value: '#0000ff',
        type: TokenTypes.COLOR,
        variableId: 'fg-key',
      }] as SingleToken<true, { path: string; variableId: string }>[];

      const result = await setValuesOnVariable(
        variables,
        tokens,
        childCollection,
        CHILD_MODE,
        baseFontSize,
        false,
        null,
        undefined,
        undefined,
        true,
      );

      // Raw value should NOT be written — deferred to reference pass
      expect(mockSetValue).not.toHaveBeenCalled();
      // Should be queued as extended reference candidate
      expect(result.referenceVariableCandidates).toHaveLength(1);
      expect(result.referenceVariableCandidates[0]).toEqual(expect.objectContaining({
        modeId: CHILD_MODE,
        referenceVariable: 'accent.default',
        collection: childCollection,
      }));
    });

    it('writes resolved number value when reference target has no variable', async () => {
      const spacing = {
        ...makeVariable('spacing/md', 'sp-key'),
        resolvedType: 'FLOAT',
        valuesByMode: { [PARENT_MODE]: 16 },
      } as unknown as Variable;

      const tokens = [{
        name: 'spacing.md',
        path: 'spacing/md',
        rawValue: '{base.spacing}',
        value: '24',
        type: TokenTypes.SPACING,
        variableId: 'sp-key',
      }] as SingleToken<true, { path: string; variableId: string }>[];

      await setValuesOnVariable(
        [spacing],
        tokens,
        childCollection,
        CHILD_MODE,
        baseFontSize,
        false,
        null,
        undefined,
        undefined,
        true,
      );

      expect(mockSetValue).toHaveBeenCalledWith(CHILD_MODE, 24);
    });

    it('skips raw write when the reference target lives in another collection', async () => {
      const fgDefault = makeVariable('fg/default', 'fg-key');
      const primitive = { ...makeVariable('colors/red/500', 'red-key'), variableCollectionId: 'primitives-coll' };

      const tokens = [{
        name: 'fg.default',
        path: 'fg/default',
        rawValue: '{colors.red.500}',
        value: '#ff0000',
        type: TokenTypes.COLOR,
        variableId: 'fg-key',
      }] as SingleToken<true, { path: string; variableId: string }>[];

      const result = await setValuesOnVariable(
        [fgDefault],
        tokens,
        childCollection,
        CHILD_MODE,
        baseFontSize,
        false,
        null,
        undefined,
        undefined,
        true,
        undefined,
        [fgDefault.name, primitive.name],
      );

      expect(mockSetValue).not.toHaveBeenCalled();
      expect(result.referenceVariableCandidates[0]).toEqual(expect.objectContaining({
        referenceVariable: 'colors.red.500',
        collection: childCollection,
      }));
    });

    it('matches inherited parent variables by name without variableId in O(1) for extended collections', async () => {
      const inherited = makeVariable('fg/default', 'fg-key');
      const tokens = [{
        name: 'fg.default',
        path: 'fg/default',
        rawValue: '#00ff00',
        value: '#00ff00',
        type: TokenTypes.COLOR,
        variableId: '',
      }] as SingleToken<true, { path: string; variableId: string }>[];

      const result = await setValuesOnVariable(
        [inherited],
        tokens,
        childCollection,
        CHILD_MODE,
        baseFontSize,
        false,
        null,
        undefined,
        undefined,
        true,
      );

      expect(result.variableKeyMap['fg.default']).toBe('fg-key');
      expect(mockSetValue).toHaveBeenCalledWith(CHILD_MODE, {
        r: 0, g: 1, b: 0, a: 1,
      });
    });
  });

  describe('getVariableByIdAsync pre-fetch guard', () => {
    it('skips getVariableByIdAsync for already-indexed keys and non-VariableID hashes, but fetches unindexed VariableIDs', async () => {
      const getByIdAsyncMock = jest.fn().mockImplementation(async (id: string) => {
        if (id === 'VariableID:99:99') {
          return {
            id: 'VariableID:99:99',
            key: 'fetched-key',
            name: 'colors/fetched',
            resolvedType: 'COLOR',
            variableCollectionId: collection.id,
            valuesByMode: {},
            setValueForMode: mockSetValueForMode,
          };
        }
        return null;
      });
      figma.variables.getVariableByIdAsync = getByIdAsyncMock;

      const existingVar = {
        id: 'VariableID:309:1',
        key: '40charhashkey1234567890abcdef1234567890ab',
        name: 'colors/existing',
        resolvedType: 'COLOR',
        variableCollectionId: collection.id,
        valuesByMode: {},
        setValueForMode: mockSetValueForMode,
      } as unknown as Variable;

      const tokens = [
        {
          name: 'colors.existing',
          path: 'colors/existing',
          rawValue: '#ff0000',
          value: '#ff0000',
          type: TokenTypes.COLOR,
          variableId: '40charhashkey1234567890abcdef1234567890ab',
        },
        {
          name: 'colors.staleHash',
          path: 'colors/staleHash',
          rawValue: '#00ff00',
          value: '#00ff00',
          type: TokenTypes.COLOR,
          variableId: 'stale40charhashkey1234567890abcdef123456',
        },
        {
          name: 'colors.fetched',
          path: 'colors/fetched',
          rawValue: '#0000ff',
          value: '#0000ff',
          type: TokenTypes.COLOR,
          variableId: 'VariableID:99:99',
        },
      ] as SingleToken<true, { path: string; variableId: string }>[];

      const result = await setValuesOnVariable([existingVar], tokens, collection, mode, baseFontSize);

      // Only the unindexed VariableID:... string triggers getVariableByIdAsync
      expect(getByIdAsyncMock).toHaveBeenCalledTimes(1);
      expect(getByIdAsyncMock).toHaveBeenCalledWith('VariableID:99:99');
      expect(result.variableKeyMap['colors.fetched']).toBe('fetched-key');
    });

    it('ignores non-string variableId values and handles Object.prototype token names safely', async () => {
      const getByIdAsyncMock = jest.fn();
      figma.variables.getVariableByIdAsync = getByIdAsyncMock;

      const makeProtoVar = (name: string) => ({
        id: `VariableID:proto:${name}`,
        key: `proto-key-${name}`,
        name,
        resolvedType: 'COLOR',
        variableCollectionId: collection.id,
        valuesByMode: {},
        codeSyntax: { WEB: `var(--${name})` },
        description: '',
        scopes: [],
        hiddenFromPublishing: false,
        setValueForMode: mockSetValueForMode,
        setVariableCodeSyntax: jest.fn(),
        removeVariableCodeSyntax: jest.fn(),
      }) as unknown as Variable;

      const vars = [makeProtoVar('toString'), makeProtoVar('valueOf'), makeProtoVar('constructor')];
      const tokens = [
        {
          name: 'toString',
          path: 'toString',
          rawValue: '#ff0000',
          value: '#ff0000',
          type: TokenTypes.COLOR,
          variableId: Object.prototype.toString as unknown as string,
          $extensions: { 'com.figma.codeSyntax': { Android: 'android_val' } },
        },
        {
          name: 'valueOf',
          path: 'valueOf',
          rawValue: '#00ff00',
          value: '#00ff00',
          type: TokenTypes.COLOR,
          variableId: Object.prototype.valueOf as unknown as string,
        },
        {
          name: 'constructor',
          path: 'constructor',
          rawValue: '#0000ff',
          value: '#0000ff',
          type: TokenTypes.COLOR,
          variableId: Object.prototype.constructor as unknown as string,
        },
      ] as SingleToken<true, { path: string; variableId: string }>[];

      const result = await setValuesOnVariable(vars, tokens, collection, mode, baseFontSize, false, null, {}, {});

      expect(getByIdAsyncMock).not.toHaveBeenCalled();
      expect(result.variableKeyMap.toString).toBe('proto-key-toString');
      expect(result.variableKeyMap.valueOf).toBe('proto-key-valueOf');
      expect(result.variableKeyMap.constructor).toBe('proto-key-constructor');
      expect((vars[0] as any).removeVariableCodeSyntax).toHaveBeenCalledWith('WEB');
      expect((vars[1] as any).removeVariableCodeSyntax).toHaveBeenCalledWith('WEB');
    });
  });
});
