import { create } from 'zustand';
import type { FileScan, FileScanColors } from '@/types/FileScan';

type FileScanState = {
  scanId: string | null;
  scan: FileScan | null;
  setScan: (scanId: string | null, scan: FileScan | null) => void;
  // Colours found so far, from FILE_SCAN_PROGRESS. Progress of an older or cancelled scan is ignored.
  setProgress: (scanId: string, colors: FileScanColors) => void;
};

export const useFileScanStore = create<FileScanState>((set, get) => ({
  scanId: null,
  scan: null,
  setScan: (scanId, scan) => set({ scanId, scan }),
  setProgress: (scanId, colors) => {
    const { scanId: current, scan } = get();
    if (scanId !== current || !scan) return;
    set({ scan: { ...scan, colors } });
  },
}));
