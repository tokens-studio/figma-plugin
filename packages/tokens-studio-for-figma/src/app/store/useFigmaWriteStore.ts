import { create } from 'zustand';
import type { ExportRecord, FigmaWriteReceipt } from '@/types/FigmaWriteReceipt';
import type { ThemeObject } from '@/types';

type LastWrite = {
  receipt: FigmaWriteReceipt;
  previousRecord: ExportRecord | null;
  // Themes before the write, to put their links to variables and styles back on Undo.
  previousThemes: ThemeObject[];
  // Keys of the tokens this export added or changed since the one before.
  changedTokens: string[];
};

type FigmaWriteState = {
  record: ExportRecord | null;
  recordLoaded: boolean;
  lastWrite: LastWrite | null;
  receiptOpen: boolean;
  exportDialogOpen: boolean;
  // True when the footer status opened the export: it then shows the changes first, not the options.
  exportFromStatus: boolean;
  setRecord: (record: ExportRecord | null) => void;
  setLastWrite: (lastWrite: LastWrite | null) => void;
  setReceiptOpen: (open: boolean) => void;
  setExportDialogOpen: (open: boolean, fromStatus?: boolean) => void;
};

export const useFigmaWriteStore = create<FigmaWriteState>((set) => ({
  record: null,
  recordLoaded: false,
  lastWrite: null,
  receiptOpen: false,
  exportDialogOpen: false,
  exportFromStatus: false,
  setRecord: (record) => set({ record, recordLoaded: true }),
  setLastWrite: (lastWrite) => set({ lastWrite }),
  setReceiptOpen: (receiptOpen) => set({ receiptOpen }),
  setExportDialogOpen: (exportDialogOpen, fromStatus = false) => set({ exportDialogOpen, exportFromStatus: exportDialogOpen && fromStatus }),
}));
