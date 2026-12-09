export type AppPhase =
  | "drop"
  | "selecting"
  | "configuring"
  | "processing"
  | "complete"
  | "error";

const PHASE_SEQUENCE = [
  "drop",
  "selecting",
  "configuring",
  "processing",
  "complete",
] as const satisfies readonly AppPhase[];

export function phaseRank(phase: AppPhase): number {
  return (PHASE_SEQUENCE as readonly AppPhase[]).indexOf(phase);
}

export interface LoadedPdf {
  filePath: string;
  fileName: string;
  totalPages: number;
  fileSizeBytes: number;
  // A private temp copy of a file dropped from a browser/email: Save becomes
  // Save As so edits never land in a temp dir.
  isTemporaryCopy: boolean;
}

export interface MetaGroup {
  id: string;
  name: string;
  color: string;
}

export interface MetaGroupDirConfig {
  applyToAll: boolean;
  dir: string;
}

export interface PageGroup {
  id: string;
  name: string;
  color: string;
  pageIndices: number[]; // 0-based, may be non-contiguous
  metaGroupId: string | null;
}

export interface OutputFile {
  groupId: string;
  outputFileName: string;
}

export interface PageState {
  pageId: string; // stable identity, assigned once at load
  originalIndex: number; // index in the source PDF at load time
  rotation: 0 | 90 | 180 | 270; // delta on top of the source page's existing rotation
}

// One undo/redo entry: everything an edit in the page selector can change.
export interface HistorySnapshot {
  pages: PageState[];
  groups: PageGroup[];
  metaGroups: MetaGroup[];
  selectedPageIndices: Set<number>;
}

export const GROUP_COLORS = [
  "#6366f1", // indigo
  "#f59e0b", // amber
  "#10b981", // emerald
  "#ef4444", // red
  "#8b5cf6", // violet
  "#f97316", // orange
  "#06b6d4", // cyan
  "#ec4899", // pink
] as const;

/** Convert 0-based page indices to display range string e.g. "1–3, 5, 8–10" */
export function indicesToRangeString(indices: number[]): string {
  if (indices.length === 0) return "";
  const sorted = [...indices].sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let end = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      ranges.push(start === end ? `${start + 1}` : `${start + 1}–${end + 1}`);
      start = sorted[i];
      end = sorted[i];
    }
  }
  ranges.push(start === end ? `${start + 1}` : `${start + 1}–${end + 1}`);
  return ranges.join(", ");
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
