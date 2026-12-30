import { UpdateMode } from '@/constants/UpdateMode';
import { ThemeObjectsList } from '@/types';
import { swapStyles } from '../swapStyles';

describe('swapStyles', () => {
  const themes: ThemeObjectsList = [
    {
      id: 'light-id',
      name: 'light',
      selectedTokenSets: {},
      $figmaStyleReferences: {
        'color.background': 'S:light-bg,',
      },
    },
    {
      id: 'dark-id',
      name: 'dark',
      selectedTokenSets: {},
      $figmaStyleReferences: {
        'color.background': 'S:dark-bg,',
      },
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    figma.skipInvisibleInstanceChildren = false;
    (figma.importStyleByKeyAsync as jest.Mock).mockImplementation((key: string) => Promise.resolve({ id: `S:${key},` }));
    (figma.getStyleById as jest.Mock).mockImplementation((id: string) => ({ id }));
  });

  afterEach(() => {
    figma.skipInvisibleInstanceChildren = false;
  });

  it('swaps styles on hidden layers inside instances without enabling skipInvisibleInstanceChildren', async () => {
    const visibleChild = {
      type: 'RECTANGLE',
      visible: true,
      fillStyleId: 'S:light-bg,1:1',
      strokeStyleId: '',
      effectStyleId: '',
    };
    const hiddenChild = {
      type: 'RECTANGLE',
      visible: false,
      fillStyleId: 'S:light-bg,1:1',
      strokeStyleId: '',
      effectStyleId: '',
    };
    const allChildren = [visibleChild, hiddenChild];

    const instanceNode = {
      type: 'INSTANCE',
      fillStyleId: '',
      strokeStyleId: '',
      effectStyleId: '',
      get children() {
        return figma.skipInvisibleInstanceChildren
          ? allChildren.filter((child) => child.visible)
          : allChildren;
      },
    };

    figma.currentPage.children = [instanceNode as unknown as SceneNode];

    await swapStyles({ default: 'dark-id' }, themes, UpdateMode.PAGE);

    expect(figma.skipInvisibleInstanceChildren).toBe(false);
    expect(visibleChild.fillStyleId).toBe('S:dark-bg,');
    expect(hiddenChild.fillStyleId).toBe('S:dark-bg,');
  });

  it('supports SELECTION, DOCUMENT, and default update modes', async () => {
    const selectionRect = {
      type: 'RECTANGLE',
      fillStyleId: 'S:light-bg,1:1',
      strokeStyleId: '',
      effectStyleId: '',
    };
    const docRect = {
      type: 'RECTANGLE',
      fillStyleId: 'S:light-bg,1:1',
      strokeStyleId: '',
      effectStyleId: '',
    };
    const defaultRect = {
      type: 'RECTANGLE',
      fillStyleId: 'S:light-bg,1:1',
      strokeStyleId: '',
      effectStyleId: '',
    };

    figma.currentPage.selection = [selectionRect as unknown as SceneNode];
    await swapStyles({ default: 'dark-id' }, themes, UpdateMode.SELECTION);
    expect(selectionRect.fillStyleId).toBe('S:dark-bg,');

    figma.root.children = [{ children: [docRect] } as unknown as PageNode];
    await swapStyles({ default: 'dark-id' }, themes, UpdateMode.DOCUMENT);
    expect(docRect.fillStyleId).toBe('S:dark-bg,');

    figma.currentPage.children = [defaultRect as unknown as SceneNode];
    await swapStyles({ default: 'dark-id' }, themes, 'unknown' as UpdateMode);
    expect(defaultRect.fillStyleId).toBe('S:dark-bg,');
  });

  it('returns early when no active theme matches', async () => {
    const rect = {
      type: 'RECTANGLE',
      fillStyleId: 'S:light-bg,1:1',
      strokeStyleId: '',
      effectStyleId: '',
    };
    figma.currentPage.children = [rect as unknown as SceneNode];

    await swapStyles({ default: 'non-existent' }, themes, UpdateMode.PAGE);

    expect(rect.fillStyleId).toBe('S:light-bg,1:1');
  });
});
