import { describe, expect, it } from '@jest/globals';
import { ErrorMessages } from '@/constants/ErrorMessages';
import { mockFetch } from '../../../tests/__mocks__/fetchMock';
import { SupernovaTokenStorage } from '../SupernovaTokenStorage';

const cloudUrl = 'https://cloud.supernova.io/ws/test/ds/42-example';
const versions = {
  designSystemVersions: [
    { id: '1', isReadonly: true, meta: {} },
    { id: '2', isReadonly: false, meta: {} },
  ],
};

function respondWith(result: unknown) {
  mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ result }) });
}

function respondWithError(status: number) {
  mockFetch.mockResolvedValueOnce({ ok: false, status, text: async () => JSON.stringify({ message: 'Sync failed' }) });
}

describe('SupernovaTokenStorage', () => {
  it('reads token files from the active version of a cloud design system', async () => {
    const storage = new SupernovaTokenStorage(cloudUrl, '{}', 'test');
    const data = { gap: { value: '8px', type: 'dimension' } };
    respondWith(versions);
    respondWith({ payload: { global: data, $themes: [], $metadata: { tokenSetOrder: ['global'] } } });

    await expect(storage.read()).resolves.toEqual([
      { type: 'themes', path: '$themes.json', data: [] },
      { type: 'metadata', path: '$metadata.json', data: { tokenSetOrder: ['global'] } },
      {
        type: 'tokenSet', name: 'global', path: 'global.json', data,
      },
    ]);
    expect(mockFetch).toHaveBeenNthCalledWith(
      1,
      'https://api.supernova.io/api/v2/design-systems/42/versions',
      expect.objectContaining({ method: 'GET', headers: expect.objectContaining({ Authorization: 'Bearer test' }) }),
    );
    expect(mockFetch).toHaveBeenLastCalledWith(
      'https://api.supernova.io/api/v2/design-systems/42/versions/2/bff/token-studio',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('writes the mapping and payload to the selected environment and active version', async () => {
    const storage = new SupernovaTokenStorage('https://app.staging.supernova.io/team/45-example/tokens/list', '{"brand":"test"}', 'test');
    respondWith(versions);
    respondWith({});

    await expect(storage.write([{
      type: 'tokenSet', name: 'global', path: 'global.json', data: {},
    }])).resolves.toBe(true);
    expect(mockFetch).toHaveBeenLastCalledWith(
      'https://api.staging.supernova.io/api/v2/design-systems/45/versions/2/bff/token-studio',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(JSON.parse(mockFetch.mock.calls[1][1].body)).toMatchObject({
      settings: { dryRun: false, preciseCopy: true, verbose: false },
      mapping: { brand: 'test' },
      payload: { global: {}, $themes: [] },
    });
  });

  it('reports a missing design system as a sync error before requesting tokens', async () => {
    respondWithError(404);
    await expect(new SupernovaTokenStorage(cloudUrl, '{}', 'test').read()).resolves.toEqual({
      errorMessage: ErrorMessages.SUPERNOVA_CREDENTIAL_ERROR,
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('returns an empty result when the active version has no token data yet', async () => {
    respondWith(versions);
    respondWithError(404);
    await expect(new SupernovaTokenStorage(cloudUrl, '{}', 'test').read()).resolves.toEqual([]);
  });

  it('reports a denied read instead of returning empty tokens', async () => {
    respondWith(versions);
    respondWithError(403);
    await expect(new SupernovaTokenStorage(cloudUrl, '{}', 'test').read()).resolves.toEqual({
      errorMessage: ErrorMessages.SUPERNOVA_CREDENTIAL_ERROR,
    });
  });

  it('does not write when there is no active version', async () => {
    respondWith({ designSystemVersions: [versions.designSystemVersions[0]] });
    await expect(new SupernovaTokenStorage(cloudUrl, '{}', 'test').write([])).rejects.toThrow(
      ErrorMessages.SUPERNOVA_CREDENTIAL_ERROR,
    );
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('propagates rejected writes to the sync dialog', async () => {
    respondWith(versions);
    respondWithError(400);
    await expect(new SupernovaTokenStorage(cloudUrl, '{}', 'test').write([])).rejects.toThrow('Sync failed');
  });
});
