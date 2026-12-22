import {
  MAX_SCANNED_NODES, SCAN_TIME_BUDGET_MS, cancelFileScan, clearFileScanCache, startFileScan, walkPageColors,
} from '../fileScan';
import { MessageFromPluginTypes } from '@/types/messages';

const red = { r: 1, g: 0, b: 0 };
const blue = { r: 0, g: 0, b: 1 };

function rect(color: RGB, extra: Record<string, any> = {}) {
  return {
    type: 'RECTANGLE', visible: true, fills: [{ type: 'SOLID', color, visible: true }], fillStyleId: '', ...extra,
  };
}

function frame(children: any[], extra: Record<string, any> = {}) {
  return {
    type: 'FRAME', visible: true, fills: [], fillStyleId: '', children, ...extra,
  };
}

function page(children: any[]) {
  return { id: 'page-1', name: 'Page 1', children } as unknown as PageNode;
}

const f: any = global.figma;
const flush = () => new Promise((resolve) => { setTimeout(resolve, 0); });

async function waitForDone(postMessage: jest.Mock) {
  for (let i = 0; i < 2000; i += 1) {
    if (postMessage.mock.calls.some(([msg]) => msg.colors?.done)) return;
    await flush(); // eslint-disable-line no-await-in-loop
  }
}

describe('fileScan', () => {
  let counts: { variables: any[]; paintStyles: any[] };

  beforeEach(() => {
    clearFileScanCache();
    counts = { variables: [], paintStyles: [] };
    f.variables.getLocalVariablesAsync = jest.fn(async () => counts.variables);
    f.variables.getLocalVariableCollectionsAsync = jest.fn(async () => []);
    f.getLocalPaintStylesAsync = jest.fn(async () => counts.paintStyles);
    f.getLocalTextStylesAsync = jest.fn(async () => []);
    f.getLocalEffectStylesAsync = jest.fn(async () => []);
    f.ui.postMessage = jest.fn();
    f.skipInvisibleInstanceChildren = false;
  });

  describe('walkPageColors', () => {
    it('counts loose colours, skips invisible layers and linked fills, and does not go into instances', async () => {
      const p = page([
        frame([rect(red), rect(red), rect(blue, { visible: false })]),
        rect(blue, { fillStyleId: 'S:1' }),
        rect(blue, { fills: [{ type: 'SOLID', color: blue, boundVariables: { color: { id: 'V:1' } } }] }),
        frame([rect(blue)], { type: 'INSTANCE' }),
      ]);
      const colors = await walkPageColors(p, () => true, jest.fn());
      expect(colors).toMatchObject({
        unlinkedFills: 2, distinctUnlinkedColors: 1, topColors: [{ hex: '#ff0000', count: 2 }], truncated: false, done: true,
      });
      // The frame, two red rectangles, two linked rectangles and the instance, without the instance's child.
      expect(colors?.scannedNodes).toBe(6);
      expect(f.skipInvisibleInstanceChildren).toBe(false);
    });

    it(`stops at ${MAX_SCANNED_NODES} nodes`, async () => {
      const p = page(Array.from({ length: MAX_SCANNED_NODES + 500 }, () => rect(red)));
      const colors = await walkPageColors(p, () => true, jest.fn());
      expect(colors).toMatchObject({ scannedNodes: MAX_SCANNED_NODES, truncated: true, done: true });
    });

    it(`stops after ${SCAN_TIME_BUDGET_MS} ms and yields between slices`, async () => {
      let clock = 0;
      // Every node takes 1 ms.
      const now = () => clock;
      const p = page(Array.from({ length: 4000 }, () => ({
        ...rect(red),
        get fills() { clock += 1; return [{ type: 'SOLID', color: red }]; },
      })));
      const onProgress = jest.fn();
      const colors = await walkPageColors(p, () => true, onProgress, now);
      expect(colors?.truncated).toBe(true);
      expect(colors!.scannedNodes).toBeLessThan(4000);
      expect(colors!.durationMs).toBeGreaterThanOrEqual(SCAN_TIME_BUDGET_MS);
      expect(colors!.durationMs).toBeLessThan(SCAN_TIME_BUDGET_MS + 20);
      // One progress message per slice, then the final one.
      expect(onProgress.mock.calls.length).toBeGreaterThan(100);
      expect(onProgress.mock.calls.at(-1)[0].done).toBe(true);
    });

    it('stops without a result when cancelled', async () => {
      let clock = 0;
      const p = page(Array.from({ length: 3000 }, () => ({
        ...rect(red),
        get fills() { clock += 1; return [{ type: 'SOLID', color: red }]; },
      })));
      let active = true;
      const onProgress = jest.fn(() => { active = false; });
      const colors = await walkPageColors(p, () => active, onProgress, () => clock);
      expect(colors).toBeNull();
      expect(onProgress).toHaveBeenCalledTimes(1);
    });
  });

  describe('startFileScan', () => {
    it('answers with the counts and does not walk the layers when the file has variables or styles', async () => {
      counts.variables = [{ id: 'V:1', variableCollectionId: 'C:1' }];
      f.variables.getLocalVariableCollectionsAsync = jest.fn(async () => [{ id: 'C:1', modes: [{ modeId: 'm' }] }]);
      f.currentPage = page([rect(red)]);
      const { scan } = await startFileScan();
      expect(scan).toMatchObject({ variables: 1, colors: null, pageName: 'Page 1' });
      await flush();
      expect(f.ui.postMessage).not.toHaveBeenCalled();
    });

    it('walks the layers in the background and streams the colours, then caches the page', async () => {
      f.currentPage = page([rect(red), rect(blue)]);
      const { scanId, scan } = await startFileScan();
      expect(scan.colors).toBeNull();
      await waitForDone(f.ui.postMessage);
      expect(f.ui.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({
        type: MessageFromPluginTypes.FILE_SCAN_PROGRESS, scanId, colors: expect.objectContaining({ distinctUnlinkedColors: 2, done: true }),
      }));

      f.getLocalPaintStylesAsync.mockClear();
      const again = await startFileScan();
      expect(again.scan.colors?.distinctUnlinkedColors).toBe(2);
      expect(f.getLocalPaintStylesAsync).not.toHaveBeenCalled();

      clearFileScanCache();
      await startFileScan();
      expect(f.getLocalPaintStylesAsync).toHaveBeenCalled();
    });

    it('sends nothing more once the UI cancels the scan', async () => {
      f.currentPage = page(Array.from({ length: 4000 }, () => frame([rect(red)])));
      const { scanId } = await startFileScan();
      cancelFileScan(scanId);
      for (let i = 0; i < 20; i += 1) await flush(); // eslint-disable-line no-await-in-loop
      expect(f.ui.postMessage.mock.calls.some(([msg]) => msg.colors?.done)).toBe(false);
    });
  });
});
