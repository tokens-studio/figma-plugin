// Phase A: what the file has, counted with five quick calls. This alone decides what the start screen shows.
export type FileScanCounts = {
  variables: number;
  collections: number;
  modes: number;
  paintStyles: number;
  textStyles: number;
  effectStyles: number;
};

// Phase B: solid fills on layers of the current page that use neither a variable nor a style.
// Only walked when the file has no variables and no styles, since only then do loose colours matter.
export type FileScanColors = {
  unlinkedFills: number;
  distinctUnlinkedColors: number;
  topColors: { hex: string; count: number }[];
  scannedNodes: number;
  // True when the walk stopped at the node cap or the time budget, before the end of the page.
  truncated: boolean;
  done: boolean;
  durationMs: number;
};

export type FileScan = FileScanCounts & {
  pageId: string;
  pageName: string;
  // Null when the walk is not needed.
  colors: FileScanColors | null;
};
