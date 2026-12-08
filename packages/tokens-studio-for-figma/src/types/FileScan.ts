export type FileScan = {
  variables: number;
  collections: number;
  modes: number;
  paintStyles: number;
  textStyles: number;
  effectStyles: number;
  // Solid fills on the current page that use neither a variable nor a style.
  unlinkedFills: number;
  distinctUnlinkedColors: number;
  topColors: { hex: string; count: number }[];
  scannedNodes: number;
  truncated: boolean;
  pageName: string;
  durationMs: number;
};
