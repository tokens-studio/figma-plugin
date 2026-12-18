import type { FileScan } from '@/types/FileScan';
import { getVariablesWithoutZombies } from './getVariablesWithoutZombies';

// The scan of layers stops after this many nodes, so a large page never blocks the first screen.
export const MAX_SCANNED_NODES = 5000;
const MAX_COLORS = 12;

function toHex({ r, g, b }: RGB) {
  const part = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

/**
 * Reads what the file already has that could become tokens: variables, styles, and colours on layers of the
 * current page that are not linked to a variable or a style.
 */
export async function scanFile(): Promise<FileScan> {
  const started = Date.now();
  const [variables, collections, paintStyles, textStyles, effectStyles] = await Promise.all([
    getVariablesWithoutZombies(),
    figma.variables.getLocalVariableCollectionsAsync(),
    figma.getLocalPaintStylesAsync(),
    figma.getLocalTextStylesAsync(),
    figma.getLocalEffectStylesAsync(),
  ]);

  const colorCounts = new Map<string, number>();
  let unlinkedFills = 0;
  let scannedNodes = 0;
  let truncated = false;
  const nodes = figma.currentPage.findAllWithCriteria({
    types: ['FRAME', 'RECTANGLE', 'ELLIPSE', 'TEXT', 'COMPONENT', 'INSTANCE', 'VECTOR', 'POLYGON', 'STAR'],
  });
  for (const node of nodes) {
    if (scannedNodes >= MAX_SCANNED_NODES) {
      truncated = true;
      break;
    }
    scannedNodes += 1;
    const { fills } = (node as GeometryMixin);
    const { fillStyleId } = (node as MinimalFillsMixin);
    if (Array.isArray(fills) && (!fillStyleId || typeof fillStyleId !== 'string')) {
      for (const paint of fills as Paint[]) {
        if (paint.type === 'SOLID' && paint.visible !== false && !paint.boundVariables?.color) {
          unlinkedFills += 1;
          const hex = toHex(paint.color);
          colorCounts.set(hex, (colorCounts.get(hex) ?? 0) + 1);
        }
      }
    }
  }

  const topColors = Array.from(colorCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_COLORS)
    .map(([hex, count]) => ({ hex, count }));

  return {
    variables: variables.length,
    collections: collections.length,
    modes: collections.reduce((sum, c) => sum + c.modes.length, 0),
    paintStyles: paintStyles.length,
    textStyles: textStyles.length,
    effectStyles: effectStyles.length,
    unlinkedFills,
    distinctUnlinkedColors: colorCounts.size,
    topColors,
    scannedNodes,
    truncated,
    pageName: figma.currentPage.name,
    durationMs: Date.now() - started,
  };
}
