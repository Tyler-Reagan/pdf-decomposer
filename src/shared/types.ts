// Shared IPC/data contract types used across the main, preload, and renderer
// layers. Keep this module type-only (interfaces / type aliases) so it is
// safely importable from any layer without pulling in runtime code.

export interface SplitGroup {
  groupId: string;
  outputPath: string;
  pageIndices: number[]; // 0-based
}

export interface SplitPdfParams {
  sourcePath: string;
  groups: SplitGroup[];
}

export interface SplitPdfResult {
  success: boolean;
  outputPaths: string[];
  error?: string;
}

export interface SplitProgressEvent {
  current: number;
  total: number;
  groupId?: string;
  outputPath?: string;
  done?: boolean;
}

export interface PdfInfo {
  pageCount: number;
  fileSizeBytes: number;
}

export interface SavePdfPageSpec {
  originalIndex: number;
  rotationDelta: 0 | 90 | 180 | 270; // added to page's existing getRotation()
}

export interface SavePdfParams {
  sourcePath: string;
  pages: SavePdfPageSpec[]; // final order/content — omitted originalIndex = deleted
}

export interface SavePdfResult {
  success: boolean;
  error?: string;
}

// Sent by the preload for a drag-dropped file: the OS path (may be "" when
// the file has no real path, e.g. dragged from a browser) and its bytes,
// read at drop time because such files can vanish moments later.
export interface RegisterDroppedFileParams {
  path: string;
  bytes: Uint8Array;
  name: string;
}

export interface OpenedFile {
  filePath: string;
  fileName: string;
  temporary: boolean; // true = a private temp copy, not the user's file
}
