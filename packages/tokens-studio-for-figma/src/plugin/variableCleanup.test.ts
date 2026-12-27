import {
  mockGetLocalVariables, mockGetLocalVariablesAsync, mockGetLocalVariableCollections, mockGetLocalVariableCollectionsAsync,
} from '../../tests/__mocks__/figmaMock';
import { createVariablesForThemes } from './createVariablesForThemes';
import { TokenTypes } from '@/constants/TokenTypes';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import type { SettingsState } from '@/app/store/models/settings';

it('waits for all modes before removing obsolete variables from a large collection', async () => {
  const modes = ['light', 'dark'].map((name) => ({ name, modeId: name }));
  const collection = { id: 'group', name: 'group', modes };
  const collections = [collection, { id: 'other', parentVariableCollectionId: 'unrelated', modes: [] }];
  mockGetLocalVariableCollections.mockReturnValue(collections);
  mockGetLocalVariableCollectionsAsync.mockResolvedValue(collections);

  const themes = modes.map(({ name }) => ({
    name, id: name, group: 'group', selectedTokenSets: { [name]: TokenSetStatus.ENABLED },
  }));
  const tokens = Object.fromEntries(themes.map(({ name }) => [name, Array.from({ length: 6 }, (_, index) => ({
    name: `${name}${index}`,
    value: '#ff0011',
    type: TokenTypes.COLOR as const,
    $extensions: { 'com.figma': { codeSyntax: { WEB: `var(--${name}${index})` } } },
  }))]));
  const variable = (name: string) => ({
    name,
    id: name,
    key: name,
    variableCollectionId: 'group',
    valuesByMode: {},
    resolvedType: 'COLOR',
    remove: jest.fn(),
    setValueForMode: jest.fn(),
    setVariableCodeSyntax: jest.fn(),
    codeSyntax: {},
    scopes: [],
  });
  const retained = Object.values(tokens).flat().map(({ name }) => variable(name));
  const obsolete = variable('old');
  const variables = [...retained, obsolete];
  mockGetLocalVariables.mockReturnValue(variables);
  mockGetLocalVariablesAsync.mockResolvedValue(variables);
  const result = await createVariablesForThemes({
    themes,
    tokens,
    withModes: true,
    selectedIds: ['light', 'dark'],
    overallConfig: {},
    targets: themes.map((theme) => ({ resultKey: theme.id, theme })),
    settings: { variablesColor: true, removeStylesAndVariablesWithoutConnection: true } as SettingsState,
  });
  expect(Object.keys(result.allVariableCollectionIds)).toEqual(['light', 'dark']);
  retained.forEach((v) => expect(v.remove).not.toHaveBeenCalled());
  expect(obsolete.remove).toHaveBeenCalledTimes(1);
  expect(obsolete.remove.mock.invocationCallOrder[0]).toBeGreaterThan(retained[11].setValueForMode.mock.invocationCallOrder[0]);
});
