// Shared IPC/data contract types used across the main, preload, and renderer
// layers. Keep this module type-only (interfaces / type aliases) so it is
// safely importable from any layer without pulling in runtime code. Pure
// runtime helpers shared across layers live in sibling modules (e.g.
// ./filename.ts).

export interface SplitGroup {
  groupId: string;
  outputDir: string; // a folder the user chose
  baseName: string; // file name without .pdf; main sanitizes it again
  pageIndices: number[]; // 0-based
}

export interface SplitPdfParams {
  sourcePath: string;
  groups: SplitGroup[];
  overwrite: boolean; // replace files that already exist on disk
}

export interface SplitPdfResult {
  success: boolean;
  outputPaths: string[]; // on failure: the files written before it
  failedGroupId?: string;
  error?: string;
}

export interface OutputTarget {
  outputDir: string;
  baseName: string;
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
  savedPath?: string; // where it was written (differs from source after Save As)
  savedSizeBytes?: number; // the written file's size
  canceled?: boolean; // user dismissed the Save As dialog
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
