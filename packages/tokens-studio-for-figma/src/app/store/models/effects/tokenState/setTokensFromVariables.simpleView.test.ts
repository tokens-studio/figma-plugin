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
});
