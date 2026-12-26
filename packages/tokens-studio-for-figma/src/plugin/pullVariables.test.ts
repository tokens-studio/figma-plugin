import pullVariables from './pullVariables';
import * as notifiers from './notifiers';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';

jest.mock('./getVariablesWithoutZombies', () => ({
  getVariablesWithoutZombies: jest.fn().mockResolvedValue([
    {
      name: 'Color',
      remote: false,
      resolvedType: 'COLOR',
      variableCollectionId: 'coll1',
      valuesByMode: {
        '1:0': {
          r: 1, g: 1, b: 1, a: 1,
        },
        '1:1': {
          r: 0, g: 0, b: 0, a: 1,
        },
        '1:2': {
          r: 1, g: 0, b: 0, a: 1,
        },
        '1:3': {
          r: 0.729411780834198, g: 0.8549019694328308, b: 0.3333333432674408, a: 1,
        },
      },
    },
    {
      name: 'Number1',
      remote: false,
      resolvedType: 'FLOAT',
      variableCollectionId: 'coll1',
      valuesByMode: {
        '1:0': 24,
        '1:1': 24,
        '1:2': 24,
        '1:3': 24,
      },
    },
    {
      name: 'Number2',
      remote: false,
      resolvedType: 'FLOAT',
      variableCollectionId: 'coll1',
      valuesByMode: {
        '1:0': 16,
        '1:1': 16,
        '1:2': 16,
        '1:3': 16,
      },
    },
    {
      name: 'Number3',
      remote: false,
      resolvedType: 'FLOAT',
      variableCollectionId: 'coll1',
      valuesByMode: {
        '1:0': 24.8,
        '1:1': 24.8,
        '1:2': 24.8,
        '1:3': 24.8,
      },
    },
    {
      name: 'String',
      remote: false,
      resolvedType: 'STRING',
      variableCollectionId: 'coll1',
      valuesByMode: {
        '1:0': 'Hello',
        '1:1': 'Hello',
        '1:2': 'Hello',
        '1:3': 'Hello',
      },
    },
    {
      name: 'Boolean',
      remote: false,
      resolvedType: 'BOOLEAN',
      variableCollectionId: 'coll1',
      valuesByMode: {
        '1:0': true,
        '1:1': true,
        '1:2': true,
        '1:3': true,
      },
    },
  ]),
}));

jest.mock('@/AsyncMessageChannel', () => ({
  AsyncMessageChannel: {
    PluginInstance: {
      message: jest.fn().mockResolvedValue({
        themes: [],
      }),
    },
  },
}));

const figmaMock = {
  ui: {
    postMessage: jest.fn(),
  },
  clientStorage: {
    getAsync: jest.fn().mockImplementation((key) => {
      if (key === 'uiSettings') {
        // Return a JSON string (the new code awaits twice but this string is already resolved)
        return Promise.resolve(JSON.stringify({ baseFontSize: 16 }));
      }
      return Promise.resolve(null);
    }),
  },
  variables: {
    getLocalVariableCollectionsAsync: jest.fn().mockResolvedValue([]),
    // New async version returns a promise that resolves with the expected collection
    getVariableCollectionByIdAsync: jest.fn().mockResolvedValue({
      id: 'VariableID:1:0',
      name: 'Collection 1',
      modes: [
        { name: 'Default', modeId: '1:0' },
        { name: 'Dark', modeId: '1:1' },
        { name: 'Light', modeId: '1:2' },
        { name: 'Custom', modeId: '1:3' },
      ],
    }),
    // Mock for getting a variable by ID (used for VARIABLE_ALIAS values)
    getVariableById: jest.fn().mockReturnValue({ name: 'AliasName', id: 'aliasId' }),
  },
};

Object.assign(globalThis, { figma: figmaMock });

describe('pullVariables', () => {
  const notifyStyleValuesSpy = jest.spyOn(notifiers, 'notifyVariableValues');
  const notifyRenamedCollectionsSpy = jest.spyOn(notifiers, 'notifyRenamedCollections');

  beforeEach(() => {
    jest.clearAllMocks();

    // Reset the AsyncMessageChannel mock for each test
    (AsyncMessageChannel.PluginInstance.message as jest.Mock).mockResolvedValue({
      themes: [],
    });
  });

  it.each([
    {
      useDimensions: false, useRem: false, type: 'number', values: [24, 16, 24.8],
    },
    {
      useDimensions: true, useRem: false, type: 'dimension', values: ['24px', '16px', '24.8px'],
    },
    {
      useDimensions: false, useRem: true, type: 'dimension', values: ['1.5rem', '1rem', '1.55rem'],
    },
    {
      useDimensions: true, useRem: true, type: 'dimension', values: ['1.5rem', '1rem', '1.55rem'],
    },
  ])('pulls all modes with useDimensions=$useDimensions and useRem=$useRem', async ({
    useDimensions, useRem, type, values,
  }) => {
    await pullVariables({ useDimensions, useRem }, [], false);

    const parents = ['Default', 'Dark', 'Light', 'Custom'].map((mode) => `Collection 1/${mode}`);
    const colors = ['#ffffff', '#000000', '#ff0000', '#bada55'];
    expect(notifyStyleValuesSpy).toHaveBeenCalledWith({
      colors: parents.map((parent, i) => ({
        name: 'Color', parent, type: 'color', value: colors[i],
      })),
      [`${type}s`]: values.flatMap((value, i) => parents.map((parent) => ({
        name: `Number${i + 1}`, parent, type, value,
      }))),
      booleans: parents.map((parent) => ({
        name: 'Boolean', parent, type: 'boolean', value: 'true',
      })),
      strings: parents.map((parent) => ({
        name: 'String', parent, type: 'text', value: 'Hello',
      })),
    }, []);
  });

  it('creates theme options for pro users', async () => {
    await pullVariables({ useDimensions: false, useRem: false }, [], true);

    expect(notifyStyleValuesSpy).toHaveBeenCalledWith(
      expect.any(Object),
      expect.arrayContaining([
        expect.objectContaining({
          id: expect.any(String),
          name: 'Default',
          group: 'Collection 1',
          selectedTokenSets: {
            'Collection 1/Default': 'enabled',
          },
          $figmaStyleReferences: {},
          $figmaModeId: '1:0',
          $figmaCollectionId: 'VariableID:1:0',
        }),
      ]),
    );
  });

  it('filters variables by selected collections and modes', async () => {
    const selectedCollections = {
      'VariableID:1:0': {
        name: 'Collection 1',
        selectedModes: ['1:0', '1:1'], // Only Default and Dark modes
      },
    };

    await pullVariables({
      useDimensions: false,
      useRem: false,
      selectedCollections,
    }, [], false);

    const expectedCall = expect.objectContaining({
      colors: expect.arrayContaining([
        expect.objectContaining({
          name: 'Color',
          parent: 'Collection 1/Default',
          value: '#ffffff',
        }),
        expect.objectContaining({
          name: 'Color',
          parent: 'Collection 1/Dark',
          value: '#000000',
        }),
      ]),
      numbers: expect.arrayContaining([
        expect.objectContaining({
          name: 'Number1',
          parent: 'Collection 1/Default',
          value: 24,
        }),
        expect.objectContaining({
          name: 'Number1',
          parent: 'Collection 1/Dark',
          value: 24,
        }),
      ]),
    });

    expect(notifyStyleValuesSpy).toHaveBeenCalledWith(expectedCall, []);

    // Should NOT include Light or Custom modes
    const actualCall = notifyStyleValuesSpy.mock.calls[0][0];
    const lightModeColors = actualCall.colors?.filter((c) => c.parent?.includes('/Light'));
    const customModeColors = actualCall.colors?.filter((c) => c.parent?.includes('/Custom'));

    expect(lightModeColors).toHaveLength(0);
    expect(customModeColors).toHaveLength(0);
  });

  it('excludes collections not in selectedCollections', async () => {
    const selectedCollections = {
      // Only including collection that doesn't exist in mock data
      nonExistentCollection: {
        name: 'Non-existent Collection',
        selectedModes: ['mode1'],
      },
    };

    await pullVariables({
      useDimensions: false,
      useRem: false,
      selectedCollections,
    }, [], false);

    expect(notifyStyleValuesSpy).toHaveBeenCalledWith({}, []);
  });

  async function pullRenamedMode(group: string, name: string) {
    (AsyncMessageChannel.PluginInstance.message as jest.Mock).mockResolvedValueOnce({
      themes: [{
        id: 'existing-theme',
        name,
        group,
        selectedTokenSets: { [`${group}/${name}`]: 'enabled' },
        $figmaStyleReferences: {},
        $figmaModeId: '1:0',
        $figmaCollectionId: 'VariableID:1:0',
      }],
    });
    figmaMock.variables.getVariableCollectionByIdAsync = jest.fn().mockResolvedValueOnce({
      id: 'VariableID:1:0',
      name: 'Collection 1',
      modes: [{ name: 'Default', modeId: '1:0' }],
    });
    await pullVariables({ useDimensions: false, useRem: false }, [], true);
  }

  it.each([
    ['Old Collection', 'Default'],
    ['Collection 1', 'Old Mode'],
    ['Old Collection', 'Old Mode'],
  ])('updates existing themes when %s/%s is renamed', async (group, name) => {
    await pullRenamedMode(group, name);
    expect(notifyRenamedCollectionsSpy).toHaveBeenCalledWith(
      expect.arrayContaining([[`${group}/${name}`, 'Collection 1/Default']]),
    );
  });

  it('sends renamed collections before the variables, so the import can compare them with the old sets', async () => {
    await pullRenamedMode('Old Collection', 'Default');
    expect(notifyRenamedCollectionsSpy).toHaveBeenCalled();
    expect(notifyRenamedCollectionsSpy.mock.invocationCallOrder[0]).toBeLessThan(notifyStyleValuesSpy.mock.invocationCallOrder[0]);
  });

  describe('a theme that also selects the set of another mode', () => {
    const themesSelectingDefault = [
      {
        id: 'collection-1-default',
        name: 'Default',
        group: 'Collection 1',
        selectedTokenSets: { 'Collection 1/Default': 'enabled' },
        $figmaStyleReferences: {},
        $figmaModeId: '1:0',
        $figmaCollectionId: 'VariableID:1:0',
      },
      {
        id: 'collection-1-dark',
        name: 'Dark',
        group: 'Collection 1',
        selectedTokenSets: { 'Collection 1/Default': 'source', 'Collection 1/Dark': 'enabled' },
        $figmaStyleReferences: {},
        $figmaModeId: '1:1',
        $figmaCollectionId: 'VariableID:1:0',
      },
    ];

    beforeEach(() => {
      (AsyncMessageChannel.PluginInstance.message as jest.Mock).mockResolvedValueOnce({ themes: themesSelectingDefault });
      figmaMock.variables.getVariableCollectionByIdAsync = jest.fn().mockResolvedValue({
        id: 'VariableID:1:0',
        name: 'Collection 1',
        modes: [
          { name: 'Default', modeId: '1:0' },
          { name: 'Dark', modeId: '1:1' },
        ],
      });
    });

    it('does not read that set as a renamed one while its mode still exists', async () => {
      await pullVariables({ useDimensions: false, useRem: false }, [], true);

      expect(notifyRenamedCollectionsSpy).not.toHaveBeenCalled();
    });

    it('does not read that set as a renamed one when only the other mode is imported', async () => {
      await pullVariables({
        useDimensions: false,
        useRem: false,
        selectedCollections: {
          'VariableID:1:0': { name: 'Collection 1', selectedModes: ['1:1'] },
        },
      }, [], true);

      expect(notifyRenamedCollectionsSpy).not.toHaveBeenCalled();
    });
  });
});
