import { mockCreateVariableCollection, mockGetLocalVariableCollections } from '../../tests/__mocks__/figmaMock';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { TokenTypes } from '@/constants/TokenTypes';
import createLocalVariablesWithoutModesInPlugin from './createLocalVariablesWithoutModesInPlugin';
import { SingleToken } from '@/types/tokens';
import { SettingsState } from '@/app/store/models/settings';
import * as notifiers from './notifiers';
import { MessageFromPluginTypes } from '@/types/messages';
import { BackgroundJobs } from '@/constants/BackgroundJobs';

describe('createLocalVariablesWithoutModesInPlugin', () => {
  const mockRenameMode = jest.fn();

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
    const selectedSets = [
      {
        set: 'global',
        status: TokenSetStatus.ENABLED,
      },
      {
        set: 'missing-set',
        status: TokenSetStatus.ENABLED,
      },
    ];
    expect(await createLocalVariablesWithoutModesInPlugin(tokens, settings, selectedSets)).toEqual({
      allVariableCollectionIds: {},
      totalVariables: 0,
    });
  });

  it('creates variables for enabled token sets when variable settings are enabled', async () => {
    const mockSetValueForMode = jest.fn();
    let varCounter = 0;
    figma.variables.createVariable = jest.fn().mockImplementation((name, collectionId, resolvedType) => {
      varCounter += 1;
      return {
        id: `VariableID:nomode:${varCounter}`,
        key: `key-nomode-${varCounter}`,
        name,
        resolvedType,
        variableCollectionId: collectionId,
        valuesByMode: {},
        codeSyntax: {},
        description: '',
        scopes: [],
        hiddenFromPublishing: false,
        setValueForMode: mockSetValueForMode,
        setVariableCodeSyntax: jest.fn(),
        removeVariableCodeSyntax: jest.fn(),
        remove: jest.fn(),
      } as unknown as Variable;
    });

    const mockCollection = {
      id: 'VariableCollectionId:nomode:1',
      modes: [{ name: 'global', modeId: 'mode-1' }],
      name: 'global',
      renameMode: mockRenameMode,
    } as unknown as VariableCollection;

    mockGetLocalVariableCollections.mockReturnValue([mockCollection]);
    figma.variables.getLocalVariableCollectionsAsync = jest.fn().mockResolvedValue([mockCollection]);
    figma.variables.getLocalVariablesAsync = jest.fn().mockResolvedValue([]);

    const selectedSets = [
      {
        set: 'global',
        status: TokenSetStatus.ENABLED,
      },
      {
        set: 'missing-set',
        status: TokenSetStatus.ENABLED,
      },
    ];

    const result = await createLocalVariablesWithoutModesInPlugin(
      tokens,
      { ...settings, variablesNumber: true } as SettingsState,
      selectedSets,
    );

    expect(result.allVariableCollectionIds[0]).toEqual({
      collectionId: 'VariableCollectionId:nomode:1',
      modeId: 'mode-1',
      variableIds: {
        'button.primary.borderRadius': 'key-nomode-1',
        'button.primary.width': 'key-nomode-2',
      },
    });
    expect(mockSetValueForMode).toHaveBeenCalledWith('mode-1', 8);
    expect(mockSetValueForMode).toHaveBeenCalledWith('mode-1', 16);
  });

  it('aborts cleanly when the initial getLocalVariablesAsync read fails', async () => {
    const createVarSpy = jest.fn();
    figma.variables.createVariable = createVarSpy;
    figma.variables.getLocalVariablesAsync = jest.fn().mockRejectedValueOnce(new Error('Figma RPC failed'));

    const result = await createLocalVariablesWithoutModesInPlugin(
      tokens,
      { ...settings, variablesNumber: true } as SettingsState,
      [{ set: 'global', status: TokenSetStatus.ENABLED }],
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
      id: 'VariableCollectionId:nomode:prog',
      modes: [{ name: 'global', modeId: 'mode-1' }],
      name: 'global',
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
        id: `VariableID:nmprog:${counter}`,
        key: `nmprog-key-${counter}`,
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
      ...Array.from({ length: 10 }, (_, idx) => ({
        name: `spacing.calc.${idx}`,
        value: `{spacing.base} * ${idx + 2}`,
        type: TokenTypes.SPACING,
      } as SingleToken)),
      { name: 'spacing.multi', value: '8px 16px', type: TokenTypes.SPACING } as SingleToken,
    ];

    await createLocalVariablesWithoutModesInPlugin(
      { global: refMathTokens },
      { ...settings, variablesNumber: true } as SettingsState,
      [{ set: 'global', status: TokenSetStatus.ENABLED }],
    );

    const startJobCall = postToUISpy.mock.calls.find(
      ([msg]) => msg.type === MessageFromPluginTypes.START_JOB && msg.job.name === BackgroundJobs.UI_CREATEVARIABLES,
    );
    expect(startJobCall).toBeDefined();
    expect((startJobCall![0] as any).job.totalTasks).toBe(11);
    postToUISpy.mockRestore();
  });
});
