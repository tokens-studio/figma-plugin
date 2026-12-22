import type { FileScan, FileScanColors, FileScanCounts } from '@/types/FileScan';
import { MessageFromPluginTypes } from '@/types/messages';
import { getVariablesWithoutZombies } from './getVariablesWithoutZombies';
import { postToUI } from './notifiers';

// The walk of layers stops at this many nodes or after this long, whichever comes first.
export const MAX_SCANNED_NODES = 5000;
export const SCAN_TIME_BUDGET_MS = 1500;
// The walk works in slices this long and gives Figma back control between them, so the file never freezes.
export const SLICE_MS = 8;
const MAX_COLORS = 12;

// Scans of each page, kept until the document or the current page changes.
const cache = new Map<string, FileScan>();
let activeScanId: string | null = null;
let scanCounter = 0;

export function clearFileScanCache() {
  cache.clear();
}

export function cancelFileScan(scanId: string) {
  if (activeScanId === scanId) activeScanId = null;
}

const nextTick = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });

function toHex({ r, g, b }: RGB) {
  const part = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

async function countFile(): Promise<FileScanCounts> {
  const [variables, collections, paintStyles, textStyles, effectStyles] = await Promise.all([
    getVariablesWithoutZombies(),
    figma.variables.getLocalVariableCollectionsAsync(),
    figma.getLocalPaintStylesAsync(),
    figma.getLocalTextStylesAsync(),
    figma.getLocalEffectStylesAsync(),
  ]);
  return {
    variables: variables.length,
    collections: collections.length,
    modes: collections.reduce((sum, c) => sum + c.modes.length, 0),
    paintStyles: paintStyles.length,
    textStyles: textStyles.length,
    effectStyles: effectStyles.length,
  };
}

function needsColors(counts: FileScanCounts) {
  return counts.variables + counts.paintStyles + counts.textStyles + counts.effectStyles === 0;
}

function readFills(node: SceneNode, colorCounts: Map<string, number>): number {
  const { fills } = node as GeometryMixin;
  const { fillStyleId } = node as MinimalFillsMixin;
  if (!Array.isArray(fills) || (typeof fillStyleId === 'string' && fillStyleId !== '')) return 0;
  let found = 0;
  (fills as Paint[]).forEach((paint) => {
    if (paint.type === 'SOLID' && paint.visible !== false && !paint.boundVariables?.color) {
      found += 1;
      const hex = toHex(paint.color);
      colorCounts.set(hex, (colorCounts.get(hex) ?? 0) + 1);
    }
  });
  return found;
}

/**
 * Walks the layers of a page depth first with its own stack, in slices of SLICE_MS, and stops at MAX_SCANNED_NODES
 * nodes or SCAN_TIME_BUDGET_MS. It skips invisible layers and does not go into instances.
 * `onProgress` gets the colours found so far after each slice, and once more at the end with `done: true`.
 * Returns null when the scan was cancelled.
 */
export async function walkPageColors(
  page: PageNode,
  isActive: () => boolean,
  onProgress: (colors: FileScanColors) => void,
  now: () => number = Date.now,
): Promise<FileScanColors | null> {
  const started = now();
  const colorCounts = new Map<string, number>();
  const stack: SceneNode[] = [...page.children].reverse();
  let unlinkedFills = 0;
  let scannedNodes = 0;
  let outOfTime = false;

  const snapshot = (done: boolean): FileScanColors => ({
    unlinkedFills,
    distinctUnlinkedColors: colorCounts.size,
    topColors: Array.from(colorCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_COLORS)
      .map(([hex, count]) => ({ hex, count })),
    scannedNodes,
    truncated: stack.length > 0 && (scannedNodes >= MAX_SCANNED_NODES || outOfTime),
    done,
    durationMs: now() - started,
  });

  while (stack.length > 0 && scannedNodes < MAX_SCANNED_NODES) {
    if (!isActive()) return null;
    const sliceEnd = now() + SLICE_MS;
    const skipBefore = figma.skipInvisibleInstanceChildren;
    figma.skipInvisibleInstanceChildren = true;
    try {
      while (stack.length > 0 && scannedNodes < MAX_SCANNED_NODES && now() < sliceEnd) {
        const node = stack.pop()!;
        if (node.visible === false) continue; // eslint-disable-line no-continue
        scannedNodes += 1;
        unlinkedFills += readFills(node, colorCounts);
        if (node.type !== 'INSTANCE' && 'children' in node) {
          for (let i = node.children.length - 1; i >= 0; i -= 1) stack.push(node.children[i]);
        }
      }
    } finally {
      figma.skipInvisibleInstanceChildren = skipBefore;
    }
    if (now() - started >= SCAN_TIME_BUDGET_MS) {
      outOfTime = true;
      break;
    }
    if (stack.length > 0 && scannedNodes < MAX_SCANNED_NODES) {
      onProgress(snapshot(false));
      await nextTick();
    }
  }

  if (!isActive()) return null;
  const result = snapshot(true);
  onProgress(result);
  return result;
}

/**
 * Phase A: counts what the file has and answers at once. Phase B, the walk for loose colours, then runs in the
 * background and streams FILE_SCAN_PROGRESS messages, until it ends or SCAN_FILE_CANCEL stops it.
 * A new scan cancels the one before. Only the current page is read; other pages are never loaded.
 */
export async function startFileScan(): Promise<{ scanId: string; scan: FileScan }> {
  scanCounter += 1;
  const scanId = `${Date.now()}-${scanCounter}`;
  activeScanId = scanId;
  const page = figma.currentPage;

  const cached = cache.get(page.id);
  if (cached && (!cached.colors || cached.colors.done)) return { scanId, scan: cached };

  const scan: FileScan = {
    ...(await countFile()),
    pageId: page.id,
    pageName: page.name,
    colors: null,
  };
  if (!needsColors(scan)) {
    cache.set(page.id, scan);
    return { scanId, scan };
  }

  const isActive = () => activeScanId === scanId;
  // Start the walk after the counts have gone back to the UI.
  nextTick().then(() => walkPageColors(page, isActive, (colors) => {
    postToUI({ type: MessageFromPluginTypes.FILE_SCAN_PROGRESS, scanId, colors });
  })).then((colors) => {
    if (colors) cache.set(page.id, { ...scan, colors });
    if (isActive()) activeScanId = null;
  }).catch((e) => {
    console.error('Could not scan the page for colours', e);
  });

  return { scanId, scan };
}
