import {
  emptyThemes, globalFile, nestedTokenSet, themesFile,
} from '../fixtures/tokenFiles';
import { ErrorMessages } from '@/constants/ErrorMessages';
import pjs from '../../../package.json';
import { mockFetch } from '../../../tests/__mocks__/fetchMock';
import { JSONBinTokenStorage } from '../JSONBinTokenStorage';

describe('JSONBinTokenStorage', () => {
  it('can create a new bin', async () => {
    const updatedAt = new Date().toISOString();
    await JSONBinTokenStorage.create('test', updatedAt, 'secret');
    expect(mockFetch).toBeCalledWith('https://api.jsonbin.io/v3/b', {
      method: 'POST',
      mode: 'cors',
      cache: 'no-cache',
      credentials: 'same-origin',
      body: JSON.stringify({
        values: {
          options: {},
        },
        $metadata: {
          version: pjs.version,
          updatedAt,
        },
      }, null, 2),
      headers: new Headers([
        ['Content-Type', 'application/json'],
        ['X-Master-Key', 'secret'],
        ['X-Bin-Name', 'test'],
        ['versioning', 'false'],
      ]),
    });
  });

  it('should return throw an error when there is an error creating a new bin', async () => {
    const errorText = 'An error occurred';
    mockFetch.mockImplementationOnce(() => ({
      ok: false,
      statusText: errorText,
    }));
    await expect(async () => JSONBinTokenStorage.create('', '', '')).rejects.toThrow(errorText);
  });

  it('can read JSONBin data (root version and updatedAt)', async () => {
    mockFetch.mockImplementationOnce(() => (
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          record: {
            version: '1',
            updatedAt: '2022-06-15T10:00:00.000Z',
            values: {
              global: nestedTokenSet(),
            },
            $themes: emptyThemes('light'),
          },
        }),
      })
    ));

    const storage = new JSONBinTokenStorage('jsonbinid', 'secret');
    const result = await storage.read();
    expect(result[0]).toEqual(themesFile(emptyThemes('light')));
    expect(result[1]).toEqual({
      type: 'metadata',
      path: '$metadata.json',
      data: {
        version: '1',
        updatedAt: '2022-06-15T10:00:00.000Z',
      },
    });
    expect(result[2]).toEqual(globalFile(nestedTokenSet()));
  });

  it('can read JSONBin data (metadata version and updatedAt)', async () => {
    mockFetch.mockImplementationOnce(() => (
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          record: {
            $metadata: {
              version: '1',
              updatedAt: '2022-06-15T10:00:00.000Z',
            },
            values: {
              global: nestedTokenSet(),
            },
            $themes: emptyThemes('light'),
          },
        }),
      })
    ));

    const storage = new JSONBinTokenStorage('jsonbinid', 'secret');
    const result = await storage.read();
    expect(result[0]).toEqual(themesFile(emptyThemes('light')));
    expect(result[1]).toEqual({
      type: 'metadata',
      path: '$metadata.json',
      data: {
        version: '1',
        updatedAt: '2022-06-15T10:00:00.000Z',
      },
    });
    expect(result[2]).toEqual(globalFile(nestedTokenSet()));
  });

  it('can read JSONBin data (no version or updatedat)', async () => {
    jest.useFakeTimers('modern');
    jest.setSystemTime(Date.UTC(2022, 5, 15, 10, 0, 0));

    mockFetch.mockImplementationOnce(() => (
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          record: {
            values: {
              global: nestedTokenSet(),
            },
            $themes: emptyThemes('light'),
          },
        }),
      })
    ));

    const storage = new JSONBinTokenStorage('jsonbinid', 'secret');
    const result = await storage.read();
    expect(result[0]).toEqual(themesFile(emptyThemes('light')));
    expect(result[1]).toEqual({
      type: 'metadata',
      path: '$metadata.json',
      data: {
        version: pjs.version,
        updatedAt: '2022-06-15T10:00:00.000Z',
      },
    });
    expect(result[2]).toEqual(globalFile(nestedTokenSet()));
  });

  it('can write to JSONBin (with metadata)', async () => {
    jest.useFakeTimers('modern');
    jest.setSystemTime(Date.UTC(2022, 5, 15, 10, 0, 0));

    const storage = new JSONBinTokenStorage('jsonbinid', 'secret');
    await storage.write([
      themesFile(emptyThemes('dark')),
      globalFile(nestedTokenSet()),
      {
        type: 'metadata',
        path: 'metadata.json',
        data: {
          version: pjs.version,
          updatedAt: '2022-06-15T10:00:00.000Z',
          tokenSetOrder: [],
        },
      },
    ]);

    expect(mockFetch).toBeCalledWith('https://api.jsonbin.io/v3/b/jsonbinid', {
      method: 'PUT',
      mode: 'cors',
      cache: 'no-cache',
      credentials: 'same-origin',
      body: JSON.stringify({
        values: {
          global: nestedTokenSet(),
        },
        $metadata: {
          version: pjs.version,
          updatedAt: '2022-06-15T10:00:00.000Z',
          tokenSetOrder: [],
        },
        $themes: emptyThemes('dark'),
      }),
      headers: new Headers([
        ['Content-Type', 'application/json'],
        ['X-Master-Key', 'secret'],
      ]),
    });
  });

  it('can write to JSONBin (without metadata)', async () => {
    jest.useFakeTimers('modern');
    jest.setSystemTime(Date.UTC(2022, 5, 15, 10, 0, 0));

    const storage = new JSONBinTokenStorage('jsonbinid', 'secret');
    await storage.write([
      themesFile(emptyThemes('dark')),
      globalFile(nestedTokenSet()),
    ]);

    expect(mockFetch).toBeCalledWith('https://api.jsonbin.io/v3/b/jsonbinid', {
      method: 'PUT',
      mode: 'cors',
      cache: 'no-cache',
      credentials: 'same-origin',
      body: JSON.stringify({
        values: {
          global: nestedTokenSet(),
        },
        $metadata: {
          version: pjs.version,
          updatedAt: '2022-06-15T10:00:00.000Z',
        },
        $themes: emptyThemes('dark'),
      }),
      headers: new Headers([
        ['Content-Type', 'application/json'],
        ['X-Master-Key', 'secret'],
      ]),
    });
  });

  it('can write to JSONBin (without most keys)', async () => {
    jest.useFakeTimers('modern');
    jest.setSystemTime(Date.UTC(2022, 5, 15, 10, 0, 0));

    const storage = new JSONBinTokenStorage('jsonbinid', 'secret');
    await storage.write([
      globalFile(nestedTokenSet()),
    ]);

    expect(mockFetch).toBeCalledWith('https://api.jsonbin.io/v3/b/jsonbinid', {
      method: 'PUT',
      mode: 'cors',
      cache: 'no-cache',
      credentials: 'same-origin',
      body: JSON.stringify({
        values: {
          global: nestedTokenSet(),
        },
        $metadata: {
          version: pjs.version,
          updatedAt: '2022-06-15T10:00:00.000Z',
        },
        $themes: [],
      }),
      headers: new Headers([
        ['Content-Type', 'application/json'],
        ['X-Master-Key', 'secret'],
      ]),
    });
  });

  it('throws the write Error', async () => {
    const errorText = 'Something went wrong';
    mockFetch.mockImplementationOnce(() => ({
      ok: false,
      statusText: errorText,
    }));
    const storage = new JSONBinTokenStorage('jsonbinid', 'secret');

    await expect(async () => storage.write([])).rejects.toThrow(errorText);
  });

  it('should return validation error when the content(s) are invalid', async () => {
    mockFetch.mockImplementationOnce(() => (
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve(''),
      })
    ));

    const storage = new JSONBinTokenStorage('jsonbinid', 'secret');
    expect(await storage.read()).toEqual({
      errorMessage: ErrorMessages.VALIDATION_ERROR,
    });
  });
});
