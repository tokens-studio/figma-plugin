import {
  mockGetAsync, mockRootGetSharedPluginData, mockRootSetSharedPluginData, mockSetAsync,
} from '../../../tests/__mocks__/figmaMock';
import { FigmaStorageProperty, FigmaStorageType } from '../FigmaStorageProperty';

describe('FigmaStorageProperty', () => {
  const stringify = (value: number[]) => JSON.stringify(value);
  const parse = (value: string) => JSON.parse(value) as number[];

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('reads and writes client storage', async () => {
    const property = new FigmaStorageProperty<number[]>(FigmaStorageType.CLIENT_STORAGE, 'numbers', stringify, parse);

    await property.write([1, 2]);
    expect(mockSetAsync).toHaveBeenLastCalledWith('numbers', '[1,2]');
    await property.write(null);
    expect(mockSetAsync).toHaveBeenLastCalledWith('numbers', null);

    mockGetAsync.mockResolvedValueOnce('[1,2]');
    expect(await property.read()).toEqual([1, 2]);
    mockGetAsync.mockResolvedValueOnce(undefined);
    expect(await property.read()).toBeNull();
  });

  it('reads and writes shared plugin data', async () => {
    const property = new FigmaStorageProperty<number[]>(
      FigmaStorageType.SHARED_PLUGIN_DATA,
      'tokens/numbers',
      stringify,
      parse,
    );

    await property.write([1, 2]);
    expect(mockRootSetSharedPluginData).toHaveBeenLastCalledWith('tokens', 'numbers', '[1,2]');

    mockRootGetSharedPluginData.mockReturnValueOnce('[1,2]');
    expect(await property.read()).toEqual([1, 2]);
    mockRootGetSharedPluginData.mockReturnValueOnce('');
    expect(await property.read()).toBeNull();
  });

  it('stores strings as they are by default', async () => {
    const property = new FigmaStorageProperty(FigmaStorageType.CLIENT_STORAGE, 'name');

    await property.write('value');
    expect(mockSetAsync).toHaveBeenLastCalledWith('name', 'value');
    mockGetAsync.mockResolvedValueOnce('value');
    expect(await property.read()).toBe('value');
  });

  it('returns null for an unknown storage type', async () => {
    const property = new FigmaStorageProperty('unknown' as FigmaStorageType, 'name');

    expect(await property.read()).toBeNull();
  });
});
