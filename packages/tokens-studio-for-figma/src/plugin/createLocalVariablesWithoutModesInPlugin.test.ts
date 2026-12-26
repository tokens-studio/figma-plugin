import { mockCreateVariableCollection, mockGetLocalVariableCollections, mockGetLocalVariableCollectionsAsync } from '../../tests/__mocks__/figmaMock';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { TokenTypes } from '@/constants/TokenTypes';
import createLocalVariablesWithoutModesInPlugin from './createLocalVariablesWithoutModesInPlugin';
import { SingleToken } from '@/types/tokens';
import { SettingsState } from '@/app/store/models/settings';

import updateVariables from './updateVariables';

jest.mock('./updateVariables');

describe('createLocalVariablesWithoutModesInPlugin', () => {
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

  beforeEach(() => {
    mockGetLocalVariableCollections.mockReturnValue([]);
    mockGetLocalVariableCollectionsAsync.mockResolvedValue([]);
  });

  it('skips collection creation when all variable types are disabled', async () => {
    const selectedSets = [{ set: 'global', status: TokenSetStatus.ENABLED }];
    expect(await createLocalVariablesWithoutModesInPlugin(tokens, settings, selectedSets)).toEqual({
      allVariableCollectionIds: {},
      totalVariables: 0,
    });
    expect(mockCreateVariableCollection).not.toHaveBeenCalled();
  });

  it('exports enabled sets by index and keeps source sets in the resolution config', async () => {
    const selectedSets = [
      { set: 'base', status: TokenSetStatus.SOURCE },
      { set: 'global', status: TokenSetStatus.ENABLED },
    ];
    const variableIds = { 'button.primary.width': 'width-id' };
    const delta = { 'button.primary.width': '32' };
    mockCreateVariableCollection.mockReturnValueOnce({
      id: 'collection-id',
      name: 'global',
      modes: [{ modeId: 'mode-id', name: 'global' }],
      renameMode: jest.fn(),
    });
    (updateVariables as jest.Mock).mockResolvedValueOnce({
      variableIds, referenceVariableCandidate: [], removedVariables: [],
    });

    const result = await createLocalVariablesWithoutModesInPlugin(tokens, { ...settings, variablesNumber: true }, selectedSets, delta);

    expect(mockCreateVariableCollection).toHaveBeenCalledTimes(1);
    expect(mockCreateVariableCollection).toHaveBeenCalledWith('global');
    expect(updateVariables).toHaveBeenCalledWith(expect.objectContaining({
      filterByTokenSet: 'global',
      overallConfig: { base: TokenSetStatus.SOURCE, global: TokenSetStatus.ENABLED },
      serverResolvedTokens: delta,
    }));
    expect(result.allVariableCollectionIds).toEqual({
      0: { collectionId: 'collection-id', modeId: 'mode-id', variableIds },
    });
  });
});
