import { mockCreateVariableCollection, mockGetLocalVariableCollections } from '../../tests/__mocks__/figmaMock';
import { AsyncMessageTypes, GetThemeInfoMessageResult } from '@/types/AsyncMessages';
import { INTERNAL_THEMES_NO_GROUP } from '@/constants/InternalTokenGroup';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { TokenTypes } from '@/constants/TokenTypes';
import createLocalVariablesInPlugin from './createLocalVariablesInPlugin';
import { SingleToken } from '@/types/tokens';
import { SettingsState } from '@/app/store/models/settings';
import * as notifiers from './notifiers';
import { MessageFromPluginTypes } from '@/types/messages';
import { BackgroundJobs } from '@/constants/BackgroundJobs';

describe('createLocalVariablesInPlugin', () => {
  const mockRenameMode = jest.fn();
  const mockAddMode = jest.fn();
  const runAfter: (() => void)[] = [];

  const mockGetThemeInfoHandler = async (): Promise<GetThemeInfoMessageResult> => ({
    type: AsyncMessageTypes.GET_THEME_INFO,
    activeTheme: {
      [INTERNAL_THEMES_NO_GROUP]: 'light',
    },
    themes: [{
      id: 'light',
      name: 'light',
      group: 'color',
      selectedTokenSets: {
        global: TokenSetStatus.ENABLED,
      },
      $figmaStyleReferences: {},
    }],
  });

  runAfter.push(AsyncMessageChannel.ReactInstance.connect());
  AsyncMessageChannel.ReactInstance.handle(AsyncMessageTypes.GET_THEME_INFO, mockGetThemeInfoHandler);

  runAfter.push(AsyncMessageChannel.PluginInstance.connect());

  const tokens = {
    global: [
      {
        name: 'button.primary.borderRadius',
        value: '8',
        type: TokenTypes.BORDER_RADIUS,
      } as SingleToken,
      {
        name: 'button.primary.width',
        value: '16',
        type: TokenTypes.SIZING,
      } as SingleToken,
    ],
  };
  const settings = {
    baseFontSize: '16',
  } as SettingsState;

  it('when there is no collection which correspond to the theme, then we create a new collection', async () => {
    const mockLocalVariableCollections = [
      {
        id: 'VariableCollectionId:334:16746',
        modes: [
          {
            name: 'light',
            modeId: '123',
          },
        ],
        name: 'core',
      },
    ];
    const mockNewCollection = {
      id: 'VariableCollectionId:334:16723',
      modes: [
        {
          name: 'new Mode',
          modeId: '123',
        },
      ],
      name: 'color',
      renameMode: mockRenameMode,
    } as unknown as VariableCollection;
    mockGetLocalVariableCollections.mockImplementationOnce(() => mockLocalVariableCollections);
    mockCreateVariableCollection.mockImplementationOnce(() => mockNewCollection);
    expect(await createLocalVariablesInPlugin(tokens, settings)).toEqual({
      allVariableCollectionIds: {},
      totalVariables: 0,
    });
  });

  it('when there is a collection which correspond to the theme, then we update the collection', async () => {
    const mockLocalVariableCollections = [
      {
        id: 'VariableCollectionId:334:16746',
        modes: [
          {
            name: 'dark',
            modeId: '123',
          },
        ],
        name: 'color',
        addMode: mockAddMode,
      },
    ];
    mockGetLocalVariableCollections.mockImplementationOnce(() => mockLocalVariableCollections);
    mockAddMode.mockImplementationOnce(() => '234');
    expect(await createLocalVariablesInPlugin(tokens, settings)).toEqual({
      allVariableCollectionIds: {},
      totalVariables: 0,
    });
  });

  it('preserves flat com.figma.codeSyntax across repeated exports and supports legacy com.figma.codeSyntax fallback', async () => {
    const mockSetVariableCodeSyntax = jest.fn();
    const mockRemoveVariableCodeSyntax = jest.fn();
    const mockSetValueForMode = jest.fn();
    const existingVar = {
      id: 'VariableID:syntax:1',
      key: 'syntax-key-1',
      name: 'button/primary/borderRadius',
      resolvedType: 'FLOAT',
      variableCollectionId: 'VariableCollectionId:334:16746',
      valuesByMode: { 123: 8 },
      codeSyntax: {} as Record<string, string>,
      description: '',
      scopes: [],
      hiddenFromPublishing: false,
      setValueForMode: mockSetValueForMode,
      setVariableCodeSyntax: mockSetVariableCodeSyntax.mockImplementation((platform: string, val: string) => {
        existingVar.codeSyntax[platform] = val;
      }),
      removeVariableCodeSyntax: mockRemoveVariableCodeSyntax,
      remove: jest.fn(),
    } as unknown as Variable;

    const legacyVar = {
      id: 'VariableID:syntax:2',
      key: 'syntax-key-2',
      name: 'toString',
      resolvedType: 'FLOAT',
      variableCollectionId: 'VariableCollectionId:334:16746',
      valuesByMode: { 123: 4 },
      codeSyntax: { WEB: 'var(--legacy)' } as Record<string, string>,
      description: '',
      scopes: [],
      hiddenFromPublishing: false,
      setValueForMode: jest.fn(),
      setVariableCodeSyntax: jest.fn(),
      removeVariableCodeSyntax: jest.fn(),
      remove: jest.fn(),
    } as unknown as Variable;

    const mockCollection = {
      id: 'VariableCollectionId:334:16746',
      modes: [{ name: 'light', modeId: '123' }],
      name: 'color',
      addMode: mockAddMode,
      renameMode: mockRenameMode,
    } as unknown as VariableCollection;

    mockGetLocalVariableCollections.mockReturnValue([mockCollection]);
    figma.variables.getLocalVariableCollectionsAsync = jest.fn().mockResolvedValue([mockCollection]);
    figma.variables.getLocalVariablesAsync = jest.fn().mockResolvedValue([existingVar, legacyVar]);
    figma.variables.getLocalVariables = jest.fn().mockReturnValue([existingVar, legacyVar]);
    figma.variables.createVariable = jest.fn().mockReturnValue(existingVar);

    const tokensWithCodeSyntax = {
      disabled: [
        {
          name: 'ignored.token',
          value: '4',
          type: TokenTypes.SIZING,
        } as SingleToken,
      ],
      global: [
        {
          name: 'button.primary.borderRadius',
          value: '8',
          type: TokenTypes.BORDER_RADIUS,
          // Only the flat key — matching what the edit form & variable importer write
          $extensions: {
            'com.figma.codeSyntax': {
              Web: 'var(--button-radius)',
            },
          },
        } as SingleToken,
        {
          name: 'toString',
          value: '4',
          type: TokenTypes.SIZING,
          // Legacy nested fallback key + Object.prototype token name
          $extensions: {
            'com.figma': {
              codeSyntax: {
                WEB: 'var(--legacy)',
              },
            },
          },
        } as SingleToken,
        {
          name: 'button.primary.shadow',
          value: {
            x: 0, y: 2, blur: 4, spread: 0, color: '#000', type: 'dropShadow',
          },
          type: TokenTypes.BOX_SHADOW,
        } as unknown as SingleToken,
      ],
    };

    // First export sets codeSyntax
    const result1 = await createLocalVariablesInPlugin(
      tokensWithCodeSyntax,
      { ...settings, variablesNumber: true } as SettingsState,
      ['light'],
    );
    expect(result1.allVariableCollectionIds.light.variableIds).toEqual({
      'button.primary.borderRadius': 'syntax-key-1',
      toString: 'syntax-key-2',
    });
    expect(mockSetVariableCodeSyntax).toHaveBeenCalledWith('WEB', 'var(--button-radius)');
    expect(mockRemoveVariableCodeSyntax).not.toHaveBeenCalled();

    // Second export with codeSyntax already present on the variable must NOT strip it
    await createLocalVariablesInPlugin(
      tokensWithCodeSyntax,
      { ...settings, variablesNumber: true } as SettingsState,
      ['light'],
    );
    expect(mockRemoveVariableCodeSyntax).not.toHaveBeenCalled();
    expect((legacyVar as any).removeVariableCodeSyntax).not.toHaveBeenCalled();
  });

  it('aborts cleanly when the initial getLocalVariablesAsync read fails', async () => {
    const createVarSpy = jest.fn();
    figma.variables.createVariable = createVarSpy;
    figma.variables.getLocalVariablesAsync = jest.fn().mockRejectedValueOnce(new Error('Figma RPC failed'));

    const result = await createLocalVariablesInPlugin(
      tokens,
      { ...settings, variablesNumber: true } as SettingsState,
      ['light'],
    );

    expect(result).toEqual({
      allVariableCollectionIds: {},
      totalVariables: 0,
    });
    expect(createVarSpy).not.toHaveBeenCalled();
  });

  it('counts spacing and borderRadius tokens with references or math expressions in progress totalTasks', async () => {
    const postToUISpy = jest.spyOn(notifiers, 'postToUI');
    const mockCollection = {
      id: 'VariableCollectionId:progress:1',
      modes: [{ name: 'light', modeId: '123' }],
      name: 'color',
      addMode: mockAddMode,
      renameMode: mockRenameMode,
    } as unknown as VariableCollection;

    mockGetLocalVariableCollections.mockReturnValue([mockCollection]);
    figma.variables.getLocalVariableCollectionsAsync = jest.fn().mockResolvedValue([mockCollection]);
    figma.variables.getLocalVariablesAsync = jest.fn().mockResolvedValue([]);
    figma.variables.getLocalVariables = jest.fn().mockReturnValue([]);
    let counter = 0;
    figma.variables.createVariable = jest.fn().mockImplementation((name, _coll, type) => {
      counter += 1;
      return {
        id: `VariableID:prog:${counter}`,
        key: `prog-key-${counter}`,
        name,
        resolvedType: type,
        variableCollectionId: mockCollection.id,
        valuesByMode: {},
        codeSyntax: {},
        description: '',
        scopes: [],
        hiddenFromPublishing: false,
        setValueForMode: jest.fn(),
        setVariableCodeSyntax: jest.fn(),
        removeVariableCodeSyntax: jest.fn(),
        remove: jest.fn(),
      } as unknown as Variable;
    });

    const refMathTokens: SingleToken[] = [
      { name: 'spacing.base', value: '4', type: TokenTypes.SPACING } as SingleToken,
      // 10 ref/math spacing & borderRadius tokens containing spaces before resolution
      ...Array.from({ length: 5 }, (_, idx) => ({
        name: `spacing.calc.${idx}`,
        value: `{spacing.base} * ${idx + 2}`,
        type: TokenTypes.SPACING,
      } as SingleToken)),
      ...Array.from({ length: 5 }, (_, idx) => ({
        name: `radius.calc.${idx}`,
        value: `{spacing.base} + ${idx + 1}`,
        type: TokenTypes.BORDER_RADIUS,
      } as SingleToken)),
      // Multi-value spacing with no ref/math must NOT be counted
      { name: 'spacing.multi', value: '8px 16px', type: TokenTypes.SPACING } as SingleToken,
    ];

    await createLocalVariablesInPlugin(
      { global: refMathTokens },
      { ...settings, variablesNumber: true } as SettingsState,
      ['light'],
    );

    const startJobCall = postToUISpy.mock.calls.find(
      ([msg]) => msg.type === MessageFromPluginTypes.START_JOB && msg.job.name === BackgroundJobs.UI_CREATEVARIABLES,
    );
    expect(startJobCall).toBeDefined();
    expect((startJobCall![0] as any).job.totalTasks).toBe(11);
    postToUISpy.mockRestore();
  });
});
