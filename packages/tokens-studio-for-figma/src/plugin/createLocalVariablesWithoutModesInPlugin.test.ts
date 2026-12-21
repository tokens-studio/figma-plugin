import { mockCreateVariableCollection, mockGetLocalVariableCollections } from '../../tests/__mocks__/figmaMock';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { TokenTypes } from '@/constants/TokenTypes';
import createLocalVariablesWithoutModesInPlugin from './createLocalVariablesWithoutModesInPlugin';
import { SingleToken } from '@/types/tokens';
import { SettingsState } from '@/app/store/models/settings';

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
});
