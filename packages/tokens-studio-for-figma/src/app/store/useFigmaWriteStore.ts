import { create } from 'zustand';
import type { ExportRecord } from '@/types/ExportRecord';
import type { ExportStatus } from '@/utils/exportRecord';

type FigmaWriteState = {
  record: ExportRecord | null;
  recordLoaded: boolean;
  // Worked out in one place (useTrackExportStatus) and read everywhere else.
  status: ExportStatus | null;
  exportDialogOpen: boolean;
  // True when the footer status opened the export: it then shows the changes first, not the options.
  exportFromStatus: boolean;
  setRecord: (record: ExportRecord | null) => void;
  setStatus: (status: ExportStatus | null) => void;
  setExportDialogOpen: (open: boolean, fromStatus?: boolean) => void;
};

export const useFigmaWriteStore = create<FigmaWriteState>((set) => ({
  record: null,
  recordLoaded: false,
  status: null,
  exportDialogOpen: false,
  exportFromStatus: false,
  setRecord: (record) => set({ record, recordLoaded: true }),
  setStatus: (status) => set({ status }),
  setExportDialogOpen: (exportDialogOpen, fromStatus = false) => set({ exportDialogOpen, exportFromStatus: exportDialogOpen && fromStatus }),
}));
