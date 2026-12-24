import {
  getAvailableFontStylesByFamily,
  getOrResolveFontStyle,
  listAvailableFonts,
  loadFontCached,
  loadFontFamilyStylesCached,
  resetFontCaches,
  resetListAvailableFontsCache,
} from './listAvailableFonts';

describe('listAvailableFonts', () => {
  const fonts = [
    { fontName: { family: 'Inter', style: 'Regular' } },
    { fontName: { family: 'Inter', style: 'Bold' } },
    { fontName: { family: 'Roboto', style: 'Medium' } },
  ];

  beforeEach(() => {
    resetListAvailableFontsCache();
    (figma.listAvailableFontsAsync as jest.Mock).mockReset();
    (figma.loadFontAsync as jest.Mock).mockReset();
  });

  it('invokes listAvailableFontsAsync once for parallel calls', async () => {
    (figma.listAvailableFontsAsync as jest.Mock).mockResolvedValue(fonts);

    const [first, second] = await Promise.all([listAvailableFonts(), listAvailableFonts()]);

    expect(first).toEqual(fonts);
    expect(second).toEqual(fonts);
    expect(figma.listAvailableFontsAsync).toHaveBeenCalledTimes(1);
  });

  it('reuses the resolved list for a sequential second call', async () => {
    (figma.listAvailableFontsAsync as jest.Mock).mockResolvedValue(fonts);

    await listAvailableFonts();
    await listAvailableFonts();

    expect(figma.listAvailableFontsAsync).toHaveBeenCalledTimes(1);
  });

  it('falls back to an empty array when listAvailableFontsAsync resolves to nullish', async () => {
    (figma.listAvailableFontsAsync as jest.Mock).mockResolvedValue(undefined);

    await expect(listAvailableFonts()).resolves.toEqual([]);
  });

  it('retries after a rejection', async () => {
    (figma.listAvailableFontsAsync as jest.Mock)
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValueOnce(fonts);

    await expect(listAvailableFonts()).rejects.toThrow('unavailable');
    await expect(listAvailableFonts()).resolves.toEqual(fonts);
    expect(figma.listAvailableFontsAsync).toHaveBeenCalledTimes(2);
  });

  describe('getAvailableFontStylesByFamily', () => {
    it('groups styles by family and reuses the cached map across calls', async () => {
      (figma.listAvailableFontsAsync as jest.Mock).mockResolvedValue(fonts);

      const [first, second] = await Promise.all([
        getAvailableFontStylesByFamily(),
        getAvailableFontStylesByFamily(),
      ]);

      expect(first).toBe(second);
      expect(first.get('Inter')).toEqual(['Regular', 'Bold']);
      expect(first.get('Roboto')).toEqual(['Medium']);
      expect(figma.listAvailableFontsAsync).toHaveBeenCalledTimes(1);
    });

    it('clears the cached map promise on rejection and retries on the next call', async () => {
      (figma.listAvailableFontsAsync as jest.Mock)
        .mockRejectedValueOnce(new Error('font list failed'))
        .mockResolvedValueOnce(fonts);

      await expect(getAvailableFontStylesByFamily()).rejects.toThrow('font list failed');

      const map = await getAvailableFontStylesByFamily();
      expect(map.get('Inter')).toEqual(['Regular', 'Bold']);
      expect(figma.listAvailableFontsAsync).toHaveBeenCalledTimes(2);
    });
  });

  describe('loadFontCached', () => {
    it('deduplicates parallel and sequential calls for the same font', async () => {
      (figma.loadFontAsync as jest.Mock).mockResolvedValue(undefined);
      const fontName = { family: 'Inter', style: 'Regular' };

      await Promise.all([loadFontCached(fontName), loadFontCached(fontName)]);
      await loadFontCached(fontName);

      expect(figma.loadFontAsync).toHaveBeenCalledTimes(1);
      expect(figma.loadFontAsync).toHaveBeenCalledWith(fontName);
    });

    it('evicts failed font loads from the cache so subsequent calls retry', async () => {
      const fontName = { family: 'Inter', style: 'Bold' };
      (figma.loadFontAsync as jest.Mock)
        .mockRejectedValueOnce(new Error('load failed'))
        .mockResolvedValueOnce(undefined);

      await expect(loadFontCached(fontName)).rejects.toThrow('load failed');
      await expect(loadFontCached(fontName)).resolves.toBeUndefined();
      expect(figma.loadFontAsync).toHaveBeenCalledTimes(2);
    });
  });

  describe('getOrResolveFontStyle', () => {
    it('caches resolved font styles and deduplicates calls per family and style', async () => {
      const resolver = jest.fn().mockResolvedValue({ family: 'Inter', style: 'Semi Bold' });

      const first = await getOrResolveFontStyle('Inter', 'SemiBold', resolver);
      const second = await getOrResolveFontStyle('Inter', 'SemiBold', resolver);

      expect(first).toEqual({ family: 'Inter', style: 'Semi Bold' });
      expect(second).toEqual({ family: 'Inter', style: 'Semi Bold' });
      expect(resolver).toHaveBeenCalledTimes(1);
    });

    it('converts resolver rejections to null and caches the result', async () => {
      const resolver = jest.fn().mockRejectedValue(new Error('not found'));

      const first = await getOrResolveFontStyle('Inter', 'Unknown', resolver);
      const second = await getOrResolveFontStyle('Inter', 'Unknown', resolver);

      expect(first).toBeNull();
      expect(second).toBeNull();
      expect(resolver).toHaveBeenCalledTimes(1);
    });
  });

  describe('loadFontFamilyStylesCached', () => {
    it('loads all available styles for a family and deduplicates subsequent calls', async () => {
      (figma.listAvailableFontsAsync as jest.Mock).mockResolvedValue(fonts);
      (figma.loadFontAsync as jest.Mock).mockResolvedValue(undefined);

      await Promise.all([
        loadFontFamilyStylesCached('Inter'),
        loadFontFamilyStylesCached('Inter'),
      ]);
      await loadFontFamilyStylesCached('Inter');

      expect(figma.loadFontAsync).toHaveBeenCalledTimes(2);
      expect(figma.loadFontAsync).toHaveBeenCalledWith({ family: 'Inter', style: 'Regular' });
      expect(figma.loadFontAsync).toHaveBeenCalledWith({ family: 'Inter', style: 'Bold' });
    });

    it('handles families with no available styles without calling loadFontAsync', async () => {
      (figma.listAvailableFontsAsync as jest.Mock).mockResolvedValue(fonts);

      await expect(loadFontFamilyStylesCached('NonExistent')).resolves.toBeUndefined();
      expect(figma.loadFontAsync).not.toHaveBeenCalled();
    });

    it('evicts the cached family promise when loading a style fails and retries', async () => {
      (figma.listAvailableFontsAsync as jest.Mock).mockResolvedValue(fonts);
      (figma.loadFontAsync as jest.Mock)
        .mockRejectedValueOnce(new Error('font error'))
        .mockResolvedValue(undefined);

      await expect(loadFontFamilyStylesCached('Roboto')).rejects.toThrow('font error');
      await expect(loadFontFamilyStylesCached('Roboto')).resolves.toBeUndefined();
      expect(figma.loadFontAsync).toHaveBeenCalledTimes(2);
    });
  });

  describe('resetFontCaches', () => {
    it('clears loaded font and style caches while keeping listAvailableFonts cached', async () => {
      (figma.listAvailableFontsAsync as jest.Mock).mockResolvedValue(fonts);
      (figma.loadFontAsync as jest.Mock).mockResolvedValue(undefined);

      await listAvailableFonts();
      await loadFontCached({ family: 'Inter', style: 'Regular' });
      await loadFontFamilyStylesCached('Roboto');

      resetFontCaches();

      await listAvailableFonts();
      await loadFontCached({ family: 'Inter', style: 'Regular' });
      await loadFontFamilyStylesCached('Roboto');

      expect(figma.listAvailableFontsAsync).toHaveBeenCalledTimes(1);
      expect(figma.loadFontAsync).toHaveBeenCalledTimes(4);
    });
  });
});
