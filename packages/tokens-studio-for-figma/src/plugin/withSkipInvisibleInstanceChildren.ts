let skipInvisibleDepth = 0;
let savedSkipInvisible: boolean | undefined;

export async function withSkipInvisibleInstanceChildren<T>(fn: () => Promise<T> | T): Promise<T> {
  if (skipInvisibleDepth === 0) {
    savedSkipInvisible = figma.skipInvisibleInstanceChildren;
    figma.skipInvisibleInstanceChildren = true;
  }
  skipInvisibleDepth += 1;
  try {
    return await fn();
  } finally {
    skipInvisibleDepth -= 1;
    if (skipInvisibleDepth === 0) {
      figma.skipInvisibleInstanceChildren = savedSkipInvisible as boolean;
      savedSkipInvisible = undefined;
    }
  }
}
