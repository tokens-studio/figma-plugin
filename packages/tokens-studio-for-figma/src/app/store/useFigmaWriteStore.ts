import { create } from 'zustand';
import type { ExportRecord, FigmaWriteReceipt } from '@/types/FigmaWriteReceipt';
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
  lastWrite: LastWrite | null;
  receiptOpen: boolean;
  exportDialogOpen: boolean;
  setRecord: (record: ExportRecord | null) => void;
  setLastWrite: (lastWrite: LastWrite | null) => void;
  setReceiptOpen: (open: boolean) => void;
  setExportDialogOpen: (open: boolean) => void;
};

export const useFigmaWriteStore = create<FigmaWriteState>((set) => ({
  record: null,
  recordLoaded: false,
  lastWrite: null,
  receiptOpen: false,
  exportDialogOpen: false,
  setRecord: (record) => set({ record, recordLoaded: true }),
  setLastWrite: (lastWrite) => set({ lastWrite }),
  setReceiptOpen: (receiptOpen) => set({ receiptOpen }),
  setExportDialogOpen: (exportDialogOpen) => set({ exportDialogOpen }),
}));
