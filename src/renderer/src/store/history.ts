import type { Draft } from "immer";
import type {
  HistorySnapshot,
  MetaGroup,
  PageGroup,
  PageState,
} from "../types/pdf";

const MAX_UNDO = 100;
// Consecutive edits sharing a coalesce key within this window become one
// undo entry (e.g. dragging the color picker fires a change per frame).
const COALESCE_WINDOW_MS = 1000;

// The state one undo entry captures (and restores). History spans pages,
// groups, meta groups, and the selection, so those live together.
interface HistoryState {
  pages: PageState[];
  groups: PageGroup[];
  metaGroups: MetaGroup[];
  selectedPageIndices: Set<number>;
  undoStack: HistorySnapshot[];
  redoStack: HistorySnapshot[];
  historyCoalesce: { key: string; at: number } | null;
}

export function snapshot(s: Draft<HistoryState>): HistorySnapshot {
  return {
    pages: s.pages.map((p) => ({ ...p })),
    groups: s.groups.map((g) => ({ ...g, pageIndices: [...g.pageIndices] })),
    metaGroups: s.metaGroups.map((mg) => ({ ...mg })),
    selectedPageIndices: new Set(s.selectedPageIndices),
  };
}

export function restore(s: Draft<HistoryState>, snap: HistorySnapshot): void {
  s.pages = snap.pages;
  s.groups = snap.groups;
  s.metaGroups = snap.metaGroups;
  s.selectedPageIndices = snap.selectedPageIndices;
}

// Record the current state as an undo point before an edit. With a
// `coalesceKey`, a run of edits sharing that key (each within
// COALESCE_WINDOW_MS of the last) records only the first.
export function pushHistory(
  s: Draft<HistoryState>,
  coalesceKey?: string,
): void {
  const now = Date.now();
  const prev = s.historyCoalesce;
  if (
    coalesceKey !== undefined &&
    prev !== null &&
    prev.key === coalesceKey &&
    now - prev.at <= COALESCE_WINDOW_MS &&
    s.undoStack.length > 0
  ) {
    s.historyCoalesce = { key: coalesceKey, at: now };
    return;
  }
  s.undoStack.push(snapshot(s));
  if (s.undoStack.length > MAX_UNDO) {
    s.undoStack.splice(0, s.undoStack.length - MAX_UNDO);
  }
  s.redoStack = [];
  s.historyCoalesce =
    coalesceKey !== undefined ? { key: coalesceKey, at: now } : null;
}

// A color-only update coalesces per target; anything else is its own entry.
export function colorCoalesceKey(
  kind: string,
  id: string,
  updates: object,
): string | undefined {
  const keys = Object.keys(updates);
  return keys.length === 1 && keys[0] === "color"
    ? `${kind}-color:${id}`
    : undefined;
}

// No-op edits must not record undo entries, or Cmd+Z appears to do nothing.
export function hasChanges<T extends object>(
  target: T,
  updates: Partial<T>,
): boolean {
  return (Object.keys(updates) as (keyof T)[]).some(
    (key) => target[key] !== updates[key],
  );
}

export function anyGroupHasPage(
  groups: readonly PageGroup[],
  pageIndices: Set<number>,
): boolean {
  return groups.some((g) => g.pageIndices.some((p) => pageIndices.has(p)));
}
