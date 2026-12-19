import { FigmaStorageProperty, FigmaStorageType } from '../FigmaStorageProperty';
import {
  mockGetAsync,
  mockSetAsync,
  mockRootGetSharedPluginData,
  mockRootSetSharedPluginData,
} from '../../../tests/__mocks__/figmaMock';

describe('FigmaStorageProperty', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('default stringify and parse', () => {
    it('reads and writes string values with default converters in CLIENT_STORAGE', async () => {
      const prop = new FigmaStorageProperty<string>(FigmaStorageType.CLIENT_STORAGE, 'tokens/defaultKey');

      await prop.write('hello');
      expect(mockSetAsync).toHaveBeenCalledWith('tokens/defaultKey', 'hello');

      await prop.write(null);
      expect(mockSetAsync).toHaveBeenCalledWith('tokens/defaultKey', null);

      mockGetAsync.mockResolvedValueOnce('hello');
      expect(await prop.read()).toBe('hello');

      mockGetAsync.mockResolvedValueOnce(undefined);
      expect(await prop.read()).toBeNull();
    });
  });

  describe('readRaw and writeRaw', () => {
    it('reads and writes raw values in CLIENT_STORAGE without calling stringify or parse', async () => {
      const stringify = jest.fn((v: { a: number }) => JSON.stringify(v));
      const parse = jest.fn((v: string) => JSON.parse(v));
      const prop = new FigmaStorageProperty<{ a: number }>(
        FigmaStorageType.CLIENT_STORAGE,
        'tokens/rawClientKey',
        stringify,
        parse,
      );

      await prop.writeRaw('{"a":1}');
      expect(mockSetAsync).toHaveBeenCalledWith('tokens/rawClientKey', '{"a":1}');
      expect(stringify).not.toHaveBeenCalled();

      await prop.writeRaw(null);
      expect(mockSetAsync).toHaveBeenCalledWith('tokens/rawClientKey', null);

      mockGetAsync.mockResolvedValueOnce('{"a":1}');
      expect(await prop.readRaw()).toBe('{"a":1}');
      expect(parse).not.toHaveBeenCalled();

      mockGetAsync.mockResolvedValueOnce(undefined);
      expect(await prop.readRaw()).toBeNull();
    });

    it('reads and writes raw values in SHARED_PLUGIN_DATA without calling stringify or parse', async () => {
      const stringify = jest.fn((v: { a: number }) => JSON.stringify(v));
      const parse = jest.fn((v: string) => JSON.parse(v));
      const prop = new FigmaStorageProperty<{ a: number }>(
        FigmaStorageType.SHARED_PLUGIN_DATA,
        'tokens/nested/key',
        stringify,
        parse,
      );

      await prop.writeRaw('raw-payload');
      expect(mockRootSetSharedPluginData).toHaveBeenCalledWith('tokens', 'nested/key', 'raw-payload');
      expect(stringify).not.toHaveBeenCalled();

      mockRootGetSharedPluginData.mockReturnValueOnce('raw-payload');
      expect(await prop.readRaw()).toBe('raw-payload');
      expect(mockRootGetSharedPluginData).toHaveBeenCalledWith('tokens', 'nested/key');
      expect(parse).not.toHaveBeenCalled();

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
