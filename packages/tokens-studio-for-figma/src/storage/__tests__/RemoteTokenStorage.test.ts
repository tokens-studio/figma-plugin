import {
  buildRemoteFiles, RemoteTokenStorage, RemoteTokenStorageFile, RemoteTokenstorageErrorMessage,
} from '../RemoteTokenStorage';
import { getFormat, setFormat, TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';
import { TokenTypes } from '@/constants/TokenTypes';

class StubRemoteTokenStorage extends RemoteTokenStorage {
  private files: RemoteTokenStorageFile[] | RemoteTokenstorageErrorMessage;

  constructor(files: RemoteTokenStorageFile[] | RemoteTokenstorageErrorMessage) {
    super();
    this.files = files;
  }

  public async read() {
    return this.files;
  }

  public async write() {
    return true;
  }
}

describe('RemoteTokenStorage.retrieve', () => {
  it('keeps DTCG group metadata with the set when saving a changed token', async () => {
    const group = {
      $type: 'color',
      $description: 'palette',
      $extensions: { 'vendor.name': { preserved: true } },
      red: { $value: '#f00' },
    };
    const storage = new StubRemoteTokenStorage([{
      type: 'tokenSet', name: 'global', path: 'global.json', data: { colors: group },
    } as unknown as RemoteTokenStorageFile]);
    const data = await storage.retrieve({ preserveFormat: true });
    if (data?.status !== 'success') throw new Error('retrieve failed');
    data.tokens.global[0].value = '#ff0000';
    const files = buildRemoteFiles(data, { storeTokenIdInJsonEditor: true, format: TokenFormatOptions.DTCG });
    expect(files[0].data).toEqual({ colors: { ...group, red: { $value: '#ff0000' } } });
    expect(files[2].data).toEqual({ tokenSetOrder: ['global'] });
  });

  it('reads legacy files during preflight without changing a DTCG export', async () => {
    const storage = new StubRemoteTokenStorage([{
      type: 'tokenSet', name: 'global', path: 'global.json', data: { red: { type: TokenTypes.COLOR, value: '#f00' } },
    }]);
    const initial = getFormat();
    try {
      setFormat(TokenFormatOptions.DTCG);
      const data = await storage.retrieve({ preserveFormat: true });
      expect(data).toMatchObject({ status: 'success', tokens: { global: [{ name: 'red', value: '#f00' }] } });
      expect(getFormat()).toBe(TokenFormatOptions.DTCG);
    } finally {
      setFormat(initial);
    }
  });

  // Regression: pre-#3941 the phantom `tokenSetsData` diff in useChangedState.buildMetadata
  // was tripping the optimized-sync gate on every push and dropping token files. #3941
  // normalized buildMetadata to `{tokenSetOrder}` for git providers, but retrieve() left
  // `data.metadata` undefined when no `$metadata.json` was present on remote. On the next
  // push, `isEqual(undefined, {tokenSetOrder})` is false → phantom fires again → conversion
  // commits only `$metadata.json`. Normalize `data.metadata` on retrieve so the diff's
  // baseState always has the same shape as buildMetadata's compareState.
  it('normalizes missing metadata to {tokenSetOrder} matching the retrieved tokens', async () => {
    const storage = new StubRemoteTokenStorage([
      {
        type: 'tokenSet',
        name: 'global',
        path: 'global.json',
        data: {
          primary: { name: 'primary', type: TokenTypes.COLOR, value: '#000' },
        },
      },
      {
        type: 'tokenSet',
        name: 'semantic',
        path: 'semantic.json',
        data: {
          background: { name: 'background', type: TokenTypes.COLOR, value: '#fff' },
        },
      },
      {
        type: 'themes',
        path: '$themes.json',
        data: [],
      },
      // no metadata file
    ]);

    const result = await storage.retrieve();

    expect(result).not.toBeNull();
    expect(result?.status).toBe('success');
    if (result?.status !== 'success') throw new Error('retrieve failed');
    expect(result.metadata).toEqual({ tokenSetOrder: ['global', 'semantic'] });
  });

  it('preserves the file contents when a $metadata.json is present', async () => {
    const storage = new StubRemoteTokenStorage([
      {
        type: 'tokenSet',
        name: 'global',
        path: 'global.json',
        data: {
          primary: { name: 'primary', type: TokenTypes.COLOR, value: '#000' },
        },
      },
      {
        type: 'metadata',
        path: '$metadata.json',
        data: { tokenSetOrder: ['global'] },
      },
    ]);

    const result = await storage.retrieve();

    expect(result?.status).toBe('success');
    if (result?.status !== 'success') throw new Error('retrieve failed');
    expect(result.metadata).toEqual({ tokenSetOrder: ['global'] });
  });

  it('preserves an empty metadata object rather than overwriting it', async () => {
    // Guards against the normalization mistakenly firing on `{}` — an author who wrote
    // an empty $metadata.json should get {} back, not tokenSetOrder derived from tokens.
    const storage = new StubRemoteTokenStorage([
      {
        type: 'tokenSet',
        name: 'global',
        path: 'global.json',
        data: {
          primary: { name: 'primary', type: TokenTypes.COLOR, value: '#000' },
        },
      },
      {
        type: 'metadata',
        path: '$metadata.json',
        data: {},
      },
    ]);

    const result = await storage.retrieve();

    expect(result?.status).toBe('success');
    if (result?.status !== 'success') throw new Error('retrieve failed');
    expect(result.metadata).toEqual({});
  });
});
