import { setTokensFromVariables } from './setTokensFromVariables';
import { pushToTokensStudioOAuth, reloadStudioProject } from '../../../providers/tokens-studio/tokensStudioOAuth';
import { notifyToUI } from '@/plugin/notifiers';
import { store } from '@/app/store';
import { StorageProviderType } from '@/constants/StorageProviderType';

jest.mock('../../../providers/tokens-studio/tokensStudioOAuth', () => ({
  pushToTokensStudioOAuth: jest.fn(async () => ({})),
  reloadStudioProject: jest.fn(async () => {}),
}));
jest.mock('./utils/pushThemeToTokensStudioOAuth', () => ({
  pushThemeToTokensStudioOAuth: jest.fn(async () => ({ ok: true })),
  notifyThemePushFailures: jest.fn(),
}));
jest.mock('@/plugin/notifiers', () => ({ notifyToUI: jest.fn() }));
jest.mock('@/app/store', () => ({ store: { getState: jest.fn() } }));

describe('setTokensFromVariables in a Simple project', () => {
  it('takes refused sets out of the dialog and still remembers the sets it wrote', async () => {
    let tokenSetMetadata: Record<string, any> = { 'Scheme/Default': { id: 's-default' } };
    jest.mocked(store.getState).mockImplementation(() => ({
      uiState: { api: { provider: StorageProviderType.TOKENS_STUDIO_OAUTH, id: 'p1', changeSetId: 'cs1' } },
      tokenState: {
        tokens: { 'Scheme/Default': [] },
        importedTokens: {
          newTokens: [
            {
              name: 'accent', value: '#00f', type: 'color', parent: 'Scheme/Default',
            },
            {
              name: 'speed', value: 200, type: 'number', parent: 'Motion/Mode 1',
            },
          ],
          updatedTokens: [],
        },
        importedThemes: { newThemes: [], updatedThemes: [] },
        tokenSetMetadata,
        studioSimpleView: { projectId: 'p1', active: true, collections: [] },
      },
    } as any));
    const dispatch: any = {
      tokenState: {
        setTokenSetMetadata: jest.fn((metadata) => { tokenSetMetadata = metadata; }),
        removeImportedTokensOfSets: jest.fn(),
      },
    };
    // The reload replaces the metadata with Studio's, which knows nothing of the import.
    jest.mocked(reloadStudioProject).mockImplementation(async () => { tokenSetMetadata = { 'Scheme/Default': { id: 's-default' } }; });

    await setTokensFromVariables(dispatch)({} as any, {});

    expect(jest.mocked(pushToTokensStudioOAuth).mock.calls.map(([args]) => args.action)).toEqual(['BATCH_CREATE_TOKENS']);
    expect(notifyToUI).toHaveBeenCalledWith(expect.stringContaining('Nothing was imported into "Motion/Mode 1"'), { error: true });
    expect(dispatch.tokenState.removeImportedTokensOfSets).toHaveBeenCalledWith(['Motion/Mode 1']);
    expect(tokenSetMetadata).toEqual({ 'Scheme/Default': { id: 's-default', fromVariableImport: true } });
  });

  describe('one batch per collection', () => {
    const view = {
      projectId: 'p1',
      active: true,
      collections: [
        {
          id: 'g-color',
          name: 'Color-mode',
          defaultModeId: 'o-default',
          modes: [
            {
              id: 'o-default', name: 'Default', tokenSetId: 's-default', tokenSetName: 'Color-mode/Default',
            },
            {
              id: 'o-light', name: 'Light', tokenSetId: 's-light', tokenSetName: 'Color-mode/Light',
            },
            {
              id: 'o-dark', name: 'Dark', tokenSetId: 's-dark', tokenSetName: 'Color-mode/Dark',
            },
          ],
        },
        {
          id: 'g-space',
          name: 'Spacing',
          defaultModeId: 'o-base',
          modes: [{
            id: 'o-base', name: 'Base', tokenSetId: 's-base', tokenSetName: 'Spacing/Base',
          }],
        },
      ],
    };
    const token = (name: string, parent: string) => ({
      name, value: '#00f', type: 'color', parent,
    });
    let tokenSetMetadata: Record<string, any>;
    let dispatch: any;

    function connect(newTokens: any[], tokens: Record<string, any[]> = {}) {
      tokenSetMetadata = {
        'Color-mode/Default': { id: 's-default' },
        'Color-mode/Light': { id: 's-light' },
        'Color-mode/Dark': { id: 's-dark' },
        'Spacing/Base': { id: 's-base' },
      };
      jest.mocked(store.getState).mockImplementation(() => ({
        uiState: { api: { provider: StorageProviderType.TOKENS_STUDIO_OAUTH, id: 'p1', changeSetId: 'cs1' } },
        tokenState: {
          tokens: {
            'Color-mode/Default': [], 'Color-mode/Light': [], 'Color-mode/Dark': [], 'Spacing/Base': [], ...tokens,
          },
          importedTokens: { newTokens, updatedTokens: [] },
          importedThemes: { newThemes: [], updatedThemes: [] },
          tokenSetMetadata,
          studioSimpleView: view,
        },
      } as any));
      dispatch = {
        tokenState: {
          setTokenSetMetadata: jest.fn((metadata) => { tokenSetMetadata = metadata; }),
          removeImportedTokensOfSets: jest.fn(),
        },
      };
    }
    const batches = () => jest.mocked(pushToTokensStudioOAuth).mock.calls
      .filter(([args]) => args.action === 'BATCH_CREATE_TOKENS')
      .map(([args]) => args.data.map((row: any) => `${row.token_set_id}:${row.name}`));
    const marked = () => Object.keys(tokenSetMetadata).filter((name) => tokenSetMetadata[name].fromVariableImport);

    beforeEach(() => {
      jest.clearAllMocks();
      jest.mocked(pushToTokensStudioOAuth).mockImplementation(async () => ({ data: {} }));
      jest.mocked(reloadStudioProject).mockImplementation(async () => {});
    });

    it('sends nothing for a collection whose default mode wasn\'t imported, and names that mode', async () => {
      connect([
        token('accent', 'Color-mode/Light'),
        token('accent', 'Color-mode/Dark'),
        token('gap', 'Spacing/Base'),
      ]);

      await setTokensFromVariables(dispatch)({} as any, {});

      expect(batches()).toEqual([['s-base:gap']]);
      expect(notifyToUI).toHaveBeenCalledWith(expect.stringMatching(/"Color-mode".*"Default"/), { error: true });
      expect(dispatch.tokenState.removeImportedTokensOfSets).toHaveBeenCalledWith(['Color-mode/Light', 'Color-mode/Dark']);
      expect(marked()).toEqual(['Spacing/Base']);
    });

    it('sends a collection whose other modes only hold tokens its default mode already has', async () => {
      connect([token('bg', 'Color-mode/Light')], { 'Color-mode/Default': [token('bg', 'Color-mode/Default')] });

      await setTokensFromVariables(dispatch)({} as any, {});

      expect(batches()).toEqual([['s-light:bg']]);
      expect(notifyToUI).not.toHaveBeenCalled();
      expect(marked()).toEqual(['Color-mode/Light']);
    });

    it('marks nothing as imported from a batch Studio refused', async () => {
      connect([token('accent', 'Color-mode/Default'), token('accent', 'Color-mode/Light'), token('gap', 'Spacing/Base')]);
      jest.mocked(pushToTokensStudioOAuth).mockImplementation(async ({ data }) => (
        data.some((row: any) => row.token_set_id === 's-base') ? null : { data: {} }
      ));

      await setTokensFromVariables(dispatch)({} as any, {});

      expect(batches()).toEqual([['s-default:accent', 's-light:accent'], ['s-base:gap']]);
      expect(dispatch.tokenState.removeImportedTokensOfSets).toHaveBeenCalledWith(['Spacing/Base']);
      expect(reloadStudioProject).toHaveBeenCalled();
      expect(marked()).toEqual(['Color-mode/Default', 'Color-mode/Light']);
    });
  });
});
