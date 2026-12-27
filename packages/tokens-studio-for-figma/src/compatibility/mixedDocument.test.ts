import { createMockStore } from '../../tests/config/setupTest';
import { TokenFormatOptions } from '@/core/formats/keys';
import { documentSettings } from '@/core/formats/document';
import { buildRemoteFiles, RemoteTokenStorage, RemoteTokenStorageFile } from '@/storage/RemoteTokenStorage';
import { complexSingleFileSchema, singleFileSchema } from '@/storage/schemas';
import { getFormat, setFormat } from '@/plugin/TokenFormatStoreClass';
import type { SetTokenDataPayload } from '@/types/payloads';
import stringifyTokens from '@/utils/stringifyTokens';

const legacy = { red: { value: '#f00', type: 'color' } };
const modern = {
  $description: 'Palette',
  $extensions: { 'example.vendor': { palette: [false, 0] } },
  colors: { $type: 'color', primary: { $value: '{red}' } },
};
const values = { legacy, modern };
const formats = { legacy: TokenFormatOptions.Legacy, modern: TokenFormatOptions.DTCG };

class MixedProject extends RemoteTokenStorage {
  public async read() {
    return Object.entries(values).map(([name, data]) => ({
      type: 'tokenSet', name, path: `${name}.json`, data,
    })) as unknown as RemoteTokenStorageFile[];
  }

  public async write() {
    return true;
  }
}

const initial = getFormat();
afterEach(() => setFormat(initial));

it('keeps group fields through file and versioned provider validation', () => {
  expect(complexSingleFileSchema.parse(values)).toEqual(values);
  expect(singleFileSchema.parse({ values })).toEqual({ values });
});

it('preserves mixed files from a remote read through an editor change and a push', async () => {
  setFormat(TokenFormatOptions.Legacy);
  const remote = await new MixedProject().retrieve({ preserveFormat: true });
  if (remote?.status !== 'success') throw new Error('Cannot read mixed files');
  expect(getFormat()).toBe(TokenFormatOptions.Legacy);
  expect(remote.formats).toEqual(formats);
  const store = createMockStore({ tokenState: { activeTokenSet: 'modern' } });
  store.dispatch.tokenState.setTokenData({ ...remote, values: remote.tokens });
  const changed = { ...modern, colors: { ...modern.colors, primary: { $value: '#123456' } } };
  store.dispatch.tokenState.setJSONData(JSON.stringify(changed));
  const state = store.getState().tokenState;
  expect(state.formats).toEqual(formats);
  expect(JSON.parse(stringifyTokens(state.tokens, 'legacy', false, state.formats?.legacy, state.groups))).toEqual(legacy);
  const files = buildRemoteFiles({
    ...documentSettings(state), tokens: state.tokens, themes: state.themes,
  }, { storeTokenIdInJsonEditor: false, format: state.tokenFormat });
  expect(files[0].data).toEqual(legacy);
  expect(files[1].data).toEqual(changed);
  store.dispatch.tokenState.setTokenFormat(TokenFormatOptions.DTCG);
  expect(store.getState().tokenState.formats).toBeUndefined();
});

it('accepts raw nested data and clears overrides when replacing the document', () => {
  const store = createMockStore({});
  store.dispatch.tokenState.setTokenData({ values: values as unknown as SetTokenDataPayload['values'], hasChangedRemote: true });
  expect(store.getState().tokenState.formats).toEqual(formats);
  store.dispatch.tokenState.setTokenData({ values: { legacy: [] } });
  expect(store.getState().tokenState.formats).toBeUndefined();
  expect(store.getState().tokenState.groups).toBeUndefined();
});
