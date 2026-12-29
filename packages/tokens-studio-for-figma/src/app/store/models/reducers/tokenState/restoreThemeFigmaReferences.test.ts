import { restoreThemeFigmaReferences } from './restoreThemeFigmaReferences';

describe('restoreThemeFigmaReferences', () => {
  it('puts back the links to Figma from before the write, and leaves the rest of each theme alone', () => {
    const before = [{
      id: 'light', name: 'Light', selectedTokenSets: {}, $figmaVariableReferences: { a: 'V:1' }, $figmaStyleReferences: {}, $figmaCollectionId: 'C:1', $figmaModeId: 'M:1',
    }];
    const state: any = {
      themes: [
        {
          id: 'light', name: 'Light renamed', selectedTokenSets: {}, $figmaVariableReferences: { a: 'V:2', b: 'V:3' }, $figmaCollectionId: 'C:2', $figmaModeId: 'M:2',
        },
        { id: 'new', name: 'New', selectedTokenSets: {} },
      ],
    };
    const next = restoreThemeFigmaReferences(state, before as any);
    expect(next.themes[0]).toMatchObject({
      name: 'Light renamed', $figmaVariableReferences: { a: 'V:1' }, $figmaCollectionId: 'C:1', $figmaModeId: 'M:1',
    });
    expect(next.themes[1]).toBe(state.themes[1]);
  });
});
