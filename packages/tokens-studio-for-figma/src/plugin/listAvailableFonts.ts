let fontsPromise: Promise<Font[]> | null = null;
let stylesByFamilyPromise: Promise<Map<string, string[]>> | null = null;
const loadedFontPromises = new Map<string, Promise<void>>();
const resolvedFontStylePromises = new Map<string, Promise<FontName | null>>();
const familyAllWeightsPromises = new Map<string, Promise<void>>();

export function listAvailableFonts(): Promise<Font[]> {
  if (!fontsPromise) {
    fontsPromise = figma.listAvailableFontsAsync().then((fonts) => fonts || []).catch((error) => {
      // Do not cache a rejected promise. The next call retries.
      fontsPromise = null;
      throw error;
    });
  }
  return fontsPromise;
}

export function getAvailableFontStylesByFamily(): Promise<Map<string, string[]>> {
  if (!stylesByFamilyPromise) {
    stylesByFamilyPromise = listAvailableFonts().then((fonts) => {
      const byFamily = new Map<string, string[]>();
      for (let i = 0; i < fonts.length; i += 1) {
        const { family, style } = fonts[i].fontName;
        let styles = byFamily.get(family);
        if (!styles) {
          styles = [];
          byFamily.set(family, styles);
        }
        styles.push(style);
      }
      return byFamily;
    }).catch((error) => {
      stylesByFamilyPromise = null;
      throw error;
    });
  }
  return stylesByFamilyPromise;
}

export function loadFontCached(fontName: FontName): Promise<void> {
  const key = `${fontName.family}\0${fontName.style}`;
  const existing = loadedFontPromises.get(key);
  if (existing) {
    return existing;
  }
  const promise = figma.loadFontAsync(fontName).catch((error) => {
    loadedFontPromises.delete(key);
    throw error;
  });
  loadedFontPromises.set(key, promise);
  return promise;
}

export function getOrResolveFontStyle(
  family: string,
  style: string,
  resolver: () => Promise<FontName | null>,
): Promise<FontName | null> {
  const key = `${family}\0${style}`;
  const existing = resolvedFontStylePromises.get(key);
  if (existing) {
    return existing;
  }
  const promise = resolver().catch(() => null);
  resolvedFontStylePromises.set(key, promise);
  return promise;
}

export function loadFontFamilyStylesCached(family: string): Promise<void> {
  let loadingPromise = familyAllWeightsPromises.get(family);
  if (!loadingPromise) {
    loadingPromise = (async () => {
      const stylesByFamily = await getAvailableFontStylesByFamily();
      const styles = stylesByFamily.get(family) ?? [];
      await Promise.all(styles.map((style) => loadFontCached({ family, style })));
    })().catch((error) => {
      familyAllWeightsPromises.delete(family);
      throw error;
    });
    familyAllWeightsPromises.set(family, loadingPromise);
  }
  return loadingPromise;
}

export function resetFontCaches(): void {
  loadedFontPromises.clear();
  resolvedFontStylePromises.clear();
  familyAllWeightsPromises.clear();
}

export function resetListAvailableFontsCache(): void {
  fontsPromise = null;
  stylesByFamilyPromise = null;
  resetFontCaches();
}
