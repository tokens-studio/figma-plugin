import { FigmaStorageProperty, FigmaStorageType } from '../FigmaStorageProperty';
import {
  mockGetAsync,
  mockSetAsync,
  mockRootGetSharedPluginData,
  mockRootSetSharedPluginData,
} from '../../../tests/__mocks__/figmaMock';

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

  describe('readRaw and writeRaw', () => {
    it('reads and writes raw values in CLIENT_STORAGE without calling stringify or parse', async () => {
      const mockStringify = jest.fn((v: { a: number }) => JSON.stringify(v));
      const mockParse = jest.fn((v: string) => JSON.parse(v));
      const prop = new FigmaStorageProperty<{ a: number }>(
        FigmaStorageType.CLIENT_STORAGE,
        'tokens/rawClientKey',
        mockStringify,
        mockParse,
      );

      await prop.writeRaw('{"a":1}');
      expect(mockSetAsync).toHaveBeenCalledWith('tokens/rawClientKey', '{"a":1}');
      expect(mockStringify).not.toHaveBeenCalled();

      await prop.writeRaw(null);
      expect(mockSetAsync).toHaveBeenCalledWith('tokens/rawClientKey', null);

      mockGetAsync.mockResolvedValueOnce('{"a":1}');
      expect(await prop.readRaw()).toBe('{"a":1}');
      expect(mockParse).not.toHaveBeenCalled();

      mockGetAsync.mockResolvedValueOnce(undefined);
      expect(await prop.readRaw()).toBeNull();
    });

    it('reads and writes raw values in SHARED_PLUGIN_DATA without calling stringify or parse', async () => {
      const mockStringify = jest.fn((v: { a: number }) => JSON.stringify(v));
      const mockParse = jest.fn((v: string) => JSON.parse(v));
      const prop = new FigmaStorageProperty<{ a: number }>(
        FigmaStorageType.SHARED_PLUGIN_DATA,
        'tokens/nested/key',
        mockStringify,
        mockParse,
      );

      await prop.writeRaw('raw-payload');
      expect(mockRootSetSharedPluginData).toHaveBeenCalledWith('tokens', 'nested/key', 'raw-payload');
      expect(mockStringify).not.toHaveBeenCalled();

      mockRootGetSharedPluginData.mockReturnValueOnce('raw-payload');
      expect(await prop.readRaw()).toBe('raw-payload');
      expect(mockRootGetSharedPluginData).toHaveBeenCalledWith('tokens', 'nested/key');
      expect(mockParse).not.toHaveBeenCalled();

      const customNode = {
        getSharedPluginData: jest.fn().mockReturnValueOnce('node-payload'),
        setSharedPluginData: jest.fn(),
      } as unknown as BaseNode;

      await prop.writeRaw('node-payload', customNode);
      expect(customNode.setSharedPluginData).toHaveBeenCalledWith('tokens', 'nested/key', 'node-payload');
      expect(await prop.readRaw(customNode)).toBe('node-payload');

      await prop.write(null, customNode);
      expect(customNode.setSharedPluginData).toHaveBeenCalledWith('tokens', 'nested/key', '');
    });
  });

  describe('unsupported storageType fallback', () => {
    it('returns null from read/readRaw and no-ops on write/writeRaw', async () => {
      const prop = new FigmaStorageProperty<string>(
        'unknown' as FigmaStorageType,
        'tokens/unknownKey',
      );

      expect(await prop.read()).toBeNull();
      expect(await prop.readRaw()).toBeNull();
      await expect(prop.write('val')).resolves.toBeUndefined();
      await expect(prop.writeRaw('val')).resolves.toBeUndefined();
      expect(mockGetAsync).not.toHaveBeenCalled();
      expect(mockSetAsync).not.toHaveBeenCalled();
      expect(mockRootGetSharedPluginData).not.toHaveBeenCalled();
      expect(mockRootSetSharedPluginData).not.toHaveBeenCalled();
    });
  });
});
