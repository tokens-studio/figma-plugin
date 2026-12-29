import { create } from 'zustand';
import type { ExportRecord } from '@/types/ExportRecord';
import type { ExportStatus } from '@/utils/exportRecord';
import type { FigmaWriteReceipt } from '@/types/FigmaWriteReceipt';
import type { ThemeObject } from '@/types';

type LastWrite = {
  receipt: FigmaWriteReceipt;
  previousRecord: ExportRecord | null;
  // Themes before the write, to put their links to variables and styles back on Undo.
  previousThemes: ThemeObject[];
};

type FigmaWriteState = {
  record: ExportRecord | null;
  recordLoaded: boolean;
  // Worked out in one place (useTrackExportStatus) and read everywhere else.
  status: ExportStatus | null;
  exportDialogOpen: boolean;
  // True when the footer status opened the export: it then shows the changes first, not the options.
  exportFromStatus: boolean;
  // The last write and its receipt. The plugin keeps only this one, and only while it is open.
  lastWrite: LastWrite | null;
  receiptOpen: boolean;
  setRecord: (record: ExportRecord | null) => void;
  setStatus: (status: ExportStatus | null) => void;
  setExportDialogOpen: (open: boolean, fromStatus?: boolean) => void;
  setLastWrite: (lastWrite: LastWrite | null) => void;
  setReceiptOpen: (open: boolean) => void;
};

export const useFigmaWriteStore = create<FigmaWriteState>((set) => ({
  record: null,
  recordLoaded: false,
  status: null,
  exportDialogOpen: false,
  exportFromStatus: false,
  lastWrite: null,
  receiptOpen: false,
  setRecord: (record) => set({ record, recordLoaded: true }),
  setStatus: (status) => set({ status }),
  setExportDialogOpen: (exportDialogOpen, fromStatus = false) => set({ exportDialogOpen, exportFromStatus: exportDialogOpen && fromStatus }),
  setLastWrite: (lastWrite) => set({ lastWrite }),
  setReceiptOpen: (receiptOpen) => set({ receiptOpen }),
}));
