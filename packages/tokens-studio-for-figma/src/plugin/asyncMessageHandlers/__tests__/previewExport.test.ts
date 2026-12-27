import { strict as assert } from 'assert';
import { createMockStore } from '../../../../tests/config/setupTest';
import {
  mockGetLocalPaintStyles, mockGetLocalTextStyles, mockGetLocalEffectStyles, mockGetLocalVariables,
  mockGetLocalVariableCollections, mockCreateVariable, mockCreateVariableCollection,
} from '../../../../tests/__mocks__/figmaMock';
import { TokenTypes } from '@/constants/TokenTypes';
import { AsyncMessageTypes, PreviewExport } from '@/types/AsyncMessages';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { previewExport } from '../previewExport';

it('previews set and theme destinations against read-only handles without probing or creating anything', async () => {
  const variable = Object.freeze({
    id: 'V', key: 'key', name: 'old', remote: false, variableCollectionId: 'C',
  });
  mockGetLocalPaintStyles.mockReturnValue([Object.freeze({ id: 'S', name: 'old' }), { id: 'unused', name: 'unused' }]);
  mockGetLocalTextStyles.mockReturnValue([]);
  mockGetLocalEffectStyles.mockReturnValue([]);
  mockGetLocalVariables.mockReturnValue([variable, {
    ...variable, id: 'old', key: 'unused', name: 'unused',
  }]);
  mockGetLocalVariableCollections.mockReturnValue([{ id: 'C', name: 'base', modes: [{ modeId: 'M', name: 'base' }] }]);
  const message: PreviewExport = {
    type: AsyncMessageTypes.PREVIEW_EXPORT,
    tokens: { base: ['accent', 'secondary'].map((name) => ({ name, type: TokenTypes.COLOR as const, value: '#123456' })) },
    settings: { ...createMockStore({}).getState().settings, renameExistingStylesAndVariables: true },
    activeTheme: {},
    selectedThemes: ['theme'],
    themes: [{
      name: 'base',
      id: 'theme',
      selectedTokenSets: { base: TokenSetStatus.ENABLED },
      $figmaStyleReferences: { accent: 'S' },
      $figmaVariableReferences: { accent: 'key' },
    }],
  };
  const expected = {
    remove: 0, create: 1, rename: 1, skipped: 0, matched: 0, conflicts: [],
  };
  assert.deepEqual(await previewExport(message), { styles: expected, variables: expected });
  const cleanup = await previewExport({ ...message, settings: { ...message.settings, removeStylesAndVariablesWithoutConnection: true } });
  assert.equal(cleanup.styles.remove, 1);
  assert.equal(cleanup.variables.remove, 1);
  const result = await previewExport({ ...message, selectedSets: [{ set: 'base', status: TokenSetStatus.ENABLED }] });
  assert.equal(result.styles.create, 2);
  assert.equal(result.variables.create, 2);
  assert.equal(mockCreateVariable.mock.calls.length, 0);
  assert.equal(mockCreateVariableCollection.mock.calls.length, 0);
});
