import { mockLoadFontAsync, mockNotify } from '../../tests/__mocks__/figmaMock';
import { setFontStyleOnTarget } from './setFontStyleOnTarget';
import { resetListAvailableFontsCache } from './listAvailableFonts';

function mockAvailableFonts(family: string, styles: string[]) {
  (figma.listAvailableFontsAsync as jest.Mock).mockResolvedValue(
    styles.map((style) => ({ fontName: { family, style } })),
  );
  mockLoadFontAsync.mockImplementation(async (fontName: FontName) => {
    const exists = fontName.family === family && styles.includes(fontName.style);
    if (!exists) {
      throw new Error('Font not available');
    }
  });
}

describe('setFontStyleOnTarget', () => {
  let target: { fontName: FontName };

  beforeEach(() => {
    resetListAvailableFontsCache();
    target = {
      fontName: { family: 'Inter', style: 'Regular' },
    };
  });

  it('applies Gotham SSm Book for numeric 400', async () => {
    mockAvailableFonts('Gotham SSm', ['Book', 'Medium', 'Bold']);

    await setFontStyleOnTarget({
      target: target as unknown as TextNode,
      value: { fontFamily: 'Gotham SSm', fontWeight: '400' },
      baseFontSize: '16',
    });

    expect(target.fontName).toEqual({ family: 'Gotham SSm', style: 'Book' });
    expect(mockNotify).not.toHaveBeenCalled();
  });

  it('applies Inter Regular for numeric 400', async () => {
    mockAvailableFonts('Inter', ['Regular', 'Medium', 'Bold']);

    await setFontStyleOnTarget({
      target: target as unknown as TextNode,
      value: { fontFamily: 'Inter', fontWeight: '400' },
      baseFontSize: '16',
    });

    expect(target.fontName).toEqual({ family: 'Inter', style: 'Regular' });
    expect(mockNotify).not.toHaveBeenCalled();
  });

  it('applies Book when the token weight is already Book', async () => {
    mockAvailableFonts('Gotham SSm', ['Book', 'Medium', 'Bold']);

    await setFontStyleOnTarget({
      target: target as unknown as TextNode,
      value: { fontFamily: 'Gotham SSm', fontWeight: 'Book' },
      baseFontSize: '16',
    });

    expect(target.fontName).toEqual({ family: 'Gotham SSm', style: 'Book' });
    expect(mockNotify).not.toHaveBeenCalled();
  });

  it('toasts when no family/weight combination can be loaded', async () => {
    mockAvailableFonts('Gotham SSm', ['Medium']);

    await setFontStyleOnTarget({
      target: target as unknown as TextNode,
      value: { fontFamily: 'Gotham SSm', fontWeight: '400' },
      baseFontSize: '16',
    });

    expect(target.fontName).toEqual({ family: 'Inter', style: 'Regular' });
    expect(mockNotify).toHaveBeenCalledWith('Error setting font family/weight combination for Gotham SSm/400', undefined);
  });

  it('caches resolved font style and loaded font across repeated and concurrent nodes', async () => {
    mockAvailableFonts('Gotham SSm', ['Book', 'Medium', 'Bold']);

    const t1 = { fontName: { family: 'Inter', style: 'Regular' } };
    const t2 = { fontName: { family: 'Inter', style: 'Regular' } };
    const t3 = { fontName: { family: 'Inter', style: 'Regular' } };

    await Promise.all([
      setFontStyleOnTarget({
        target: t1 as unknown as TextNode,
        value: { fontFamily: 'Gotham SSm', fontWeight: '400' },
        baseFontSize: '16',
      }),
      setFontStyleOnTarget({
        target: t2 as unknown as TextNode,
        value: { fontFamily: 'Gotham SSm', fontWeight: '400' },
        baseFontSize: '16',
      }),
    ]);

    await setFontStyleOnTarget({
      target: t3 as unknown as TextNode,
      value: { fontFamily: 'Gotham SSm', fontWeight: '400' },
      baseFontSize: '16',
    });

    expect(t1.fontName).toEqual({ family: 'Gotham SSm', style: 'Book' });
    expect(t2.fontName).toEqual({ family: 'Gotham SSm', style: 'Book' });
    expect(t3.fontName).toEqual({ family: 'Gotham SSm', style: 'Book' });
    // Once for direct 400 miss + once for resolved Book load (not repeated for t2/t3)
    expect(mockLoadFontAsync).toHaveBeenCalledTimes(2);
    expect(figma.listAvailableFontsAsync).toHaveBeenCalledTimes(1);
  });

  it('falls back to candidate fonts when assigning target.fontName throws', async () => {
    (figma.listAvailableFontsAsync as jest.Mock).mockResolvedValue([
      { fontName: { family: 'PrimaryFont', style: 'Regular' } },
      { fontName: { family: 'FallbackFont', style: 'Regular' } },
    ]);
    mockLoadFontAsync.mockResolvedValue(undefined);

    let assignedFont: FontName = { family: 'Inter', style: 'Regular' };
    const throwingTarget = {
      get fontName() {
        return assignedFont;
      },
      set fontName(next: FontName) {
        if (next.family !== 'FallbackFont') {
          throw new Error('Failed to assign primary font');
        }
        assignedFont = next;
      },
    };

    await setFontStyleOnTarget({
      target: throwingTarget as unknown as TextNode,
      value: { fontFamily: 'PrimaryFont, FallbackFont', fontWeight: 'Regular' },
      baseFontSize: '16',
    });

    expect(assignedFont).toEqual({ family: 'FallbackFont', style: 'Regular' });
    expect(mockNotify).not.toHaveBeenCalled();
  });

  it('notifies UI when assigning target.fontName throws for all candidate fonts', async () => {
    mockAvailableFonts('Inter', ['Regular']);

    const alwaysThrowingTarget = {
      get fontName() {
        return { family: 'Inter', style: 'Regular' };
      },
      set fontName(_next: FontName) {
        throw new Error('Cannot set fontName');
      },
    };

    await setFontStyleOnTarget({
      target: alwaysThrowingTarget as unknown as TextNode,
      value: { fontFamily: 'Inter', fontWeight: 'Regular' },
      baseFontSize: '16',
    });

    expect(mockNotify).toHaveBeenCalledWith('Error setting font family/weight combination for Inter/Regular', undefined);
  });
});
