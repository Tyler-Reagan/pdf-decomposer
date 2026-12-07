import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import { enableMapSet, type Draft } from "immer";
import type {
  AppPhase,
  LoadedPdf,
  PageGroup,
  PageState,
  HistorySnapshot,
  OutputFile,
  MetaGroup,
} from "../types/pdf";
import { GROUP_COLORS } from "../types/pdf";

enableMapSet();

let groupIdCounter = 0;
const nextGroupId = (): string => `group-${++groupIdCounter}`;

let metaGroupIdCounter = 0;
const nextMetaGroupId = (): string => `meta-group-${++metaGroupIdCounter}`;

const MAX_UNDO = 100;
// Consecutive edits sharing a coalesce key within this window become one
// undo entry (e.g. dragging the color picker fires a change per frame).
const COALESCE_WINDOW_MS = 1000;

interface PdfStore {
  // Phase
  phase: AppPhase;
  setPhase: (phase: AppPhase) => void;

  // Loaded PDF
  loadedPdf: LoadedPdf | null;
  setLoadedPdf: (pdf: LoadedPdf) => void;
  // After Save As: the document now lives at `filePath` (a real file).
  setLoadedPdfPath: (
    filePath: string,
    fileName: string,
    fileSizeBytes?: number,
  ) => void;

  // Pending page edits (rotate/delete), see #5
  pages: PageState[];
  reloadToken: number; // bumped on successful save so renderers reload the file
  rotatePages: (pageIds: string[], direction: "cw" | "ccw") => void;
  deletePages: (pageIds: string[]) => void;
  rotatePage: (pageId: string, direction: "cw" | "ccw") => void;
  deletePage: (pageId: string) => void;
  commitSave: () => void;

  // Undo/redo: one history for every edit (pages, groups, meta groups).
  undoStack: HistorySnapshot[];
  redoStack: HistorySnapshot[];
  historyCoalesce: { key: string; at: number } | null;
  undo: () => void;
  redo: () => void;

  // Page selection
  selectedPageIndices: Set<number>;
  setSelectedPageIndices: (indices: Set<number>) => void;
  togglePageSelection: (index: number) => void;
  clearSelection: () => void;

  // Groups
  groups: PageGroup[];
  addGroup: (name?: string) => PageGroup;
  // New group holding `pageIndices` (moved out of other groups): one edit.
  createGroupFromPages: (pageIndices: number[]) => PageGroup;
  removeGroup: (id: string) => void;
  updateGroup: (id: string, updates: Partial<Omit<PageGroup, "id">>) => void;
  assignPagesToGroup: (groupId: string, pageIndices: number[]) => void;
  unassignPages: (pageIndices: number[]) => void;
  // Unassign pages and delete groups this leaves empty: one edit.
  removePagesFromGroups: (pageIndices: number[]) => void;
  getGroupForPage: (pageIndex: number) => PageGroup | undefined;

  // Meta groups
  metaGroups: MetaGroup[];
  addMetaGroup: (name?: string) => MetaGroup;
  removeMetaGroup: (id: string) => void;
  updateMetaGroup: (
    id: string,
    updates: Partial<Omit<MetaGroup, "id">>,
  ) => void;
  setGroupMetaGroup: (groupId: string, metaGroupId: string | null) => void;

  // Output config
  outputFiles: OutputFile[];
  setOutputFiles: (files: OutputFile[]) => void;
  updateOutputFile: (
    groupId: string,
    updates: Partial<Omit<OutputFile, "groupId">>,
  ) => void;
  saveDirectory: string;
  setSaveDirectory: (dir: string) => void;

  // Processing
  processingProgress: number; // 0-1
  processingCurrent: number;
  processingTotal: number;
  setProcessingProgress: (current: number, total: number) => void;
  outputFilePaths: string[];
  setOutputFilePaths: (paths: string[]) => void;

  // Error
  errorMessage: string;
  setError: (msg: string) => void;

  // Tour
  tourActive: boolean;
  setTourActive: (active: boolean) => void;
  tourStepIndex: number;
  setTourStepIndex: (index: number) => void;

  // Reset
  reset: () => void;
}

type StoreState = Pick<
  PdfStore,
  | "pages"
  | "groups"
  | "metaGroups"
  | "selectedPageIndices"
  | "undoStack"
  | "redoStack"
  | "historyCoalesce"
>;

const initialState = {
  phase: "drop" as AppPhase,
  loadedPdf: null,
  pages: [] as PageState[],
  undoStack: [] as HistorySnapshot[],
  redoStack: [] as HistorySnapshot[],
  historyCoalesce: null,
  reloadToken: 0,
  selectedPageIndices: new Set<number>(),
  groups: [],
  metaGroups: [],
  outputFiles: [],
  saveDirectory: "",
  processingProgress: 0,
  processingCurrent: 0,
  processingTotal: 0,
  outputFilePaths: [],
  errorMessage: "",
  tourActive: false,
  tourStepIndex: 0,
};

function snapshot(s: Draft<StoreState>): HistorySnapshot {
  return {
    pages: s.pages.map((p) => ({ ...p })),
    groups: s.groups.map((g) => ({ ...g, pageIndices: [...g.pageIndices] })),
    metaGroups: s.metaGroups.map((mg) => ({ ...mg })),
    selectedPageIndices: new Set(s.selectedPageIndices),
  };
}

function restore(s: Draft<StoreState>, snap: HistorySnapshot): void {
  s.pages = snap.pages;
  s.groups = snap.groups;
  s.metaGroups = snap.metaGroups;
  s.selectedPageIndices = snap.selectedPageIndices;
}

// Record the current state as an undo point before an edit. With a
// `coalesceKey`, a run of edits sharing that key (each within
// COALESCE_WINDOW_MS of the last) records only the first.
function pushHistory(s: Draft<StoreState>, coalesceKey?: string): void {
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
function colorCoalesceKey(
  kind: string,
  id: string,
  updates: object,
): string | undefined {
  const keys = Object.keys(updates);
  return keys.length === 1 && keys[0] === "color"
    ? `${kind}-color:${id}`
    : undefined;
}

// True when applying `updates` would actually change anything. Group actions
// use this to avoid recording undo entries for a no-op (e.g. unassigning a
// page that isn't in any group), which would make Cmd+Z appear to do nothing.
function hasChanges<T extends object>(target: T, updates: Partial<T>): boolean {
  return (Object.keys(updates) as (keyof T)[]).some(
    (key) => target[key] !== updates[key],
  );
}

function anyGroupHasPage(
  groups: readonly PageGroup[],
  pageIndices: Set<number>,
): boolean {
  return groups.some((g) => g.pageIndices.some((p) => pageIndices.has(p)));
}

function makeGroup(existingCount: number, name?: string): PageGroup {
  return {
    id: nextGroupId(),
    name: name ?? `Output ${existingCount + 1}`,
    color: GROUP_COLORS[existingCount % GROUP_COLORS.length],
    pageIndices: [],
    metaGroupId: null,
  };
}

function normalizeRotation(r: number): 0 | 90 | 180 | 270 {
  return (((r % 360) + 360) % 360) as 0 | 90 | 180 | 270;
}

// True when `pages` differs from the file on disk: a page was deleted,
// reordered, or has a net rotation. Group edits don't count (they aren't
// written back to the PDF). A rotate followed by its inverse is clean.
export function selectHasUnsavedPageEdits(
  s: Pick<PdfStore, "loadedPdf" | "pages">,
): boolean {
  return (
    s.loadedPdf != null &&
    (s.pages.length !== s.loadedPdf.totalPages ||
      s.pages.some((p, i) => p.originalIndex !== i || p.rotation !== 0))
  );
}

// Anything leaving the page selector would throw away: unsaved page edits
// or pages assigned to output groups.
export function selectHasUnsavedWork(
  s: Pick<PdfStore, "loadedPdf" | "pages" | "groups">,
): boolean {
  return (
    selectHasUnsavedPageEdits(s) ||
    s.groups.some((g) => g.pageIndices.length > 0)
  );
}

export const usePdfStore = create<PdfStore>()(
  immer((set, get) => ({
    ...initialState,

    setPhase: (phase) =>
      set((s) => {
        s.phase = phase;
      }),

    setLoadedPdf: (pdf) =>
      set((s) => {
        s.loadedPdf = pdf;
        s.pages = Array.from({ length: pdf.totalPages }, (_, i) => ({
          pageId: `page-${i}`,
          originalIndex: i,
          rotation: 0 as const,
        }));
        s.undoStack = [];
        s.redoStack = [];
        s.historyCoalesce = null;
        s.groups = [];
        s.metaGroups = [];
        s.selectedPageIndices = new Set();
        s.outputFiles = [];
        s.saveDirectory = "";
        // Leftovers from a previous file's run.
        s.errorMessage = "";
        s.outputFilePaths = [];
        s.processingProgress = 0;
        s.processingCurrent = 0;
        s.processingTotal = 0;
      }),

    setLoadedPdfPath: (filePath, fileName, fileSizeBytes) =>
      set((s) => {
        if (!s.loadedPdf) return;
        s.loadedPdf.filePath = filePath;
        s.loadedPdf.fileName = fileName;
        s.loadedPdf.isTemporaryCopy = false;
        if (typeof fileSizeBytes === "number") {
          s.loadedPdf.fileSizeBytes = fileSizeBytes;
        }
      }),

    rotatePages: (pageIds, direction) =>
      set((s) => {
        const ids = new Set(pageIds);
        const targets = s.pages.filter((p) => ids.has(p.pageId));
        if (targets.length === 0) return;
        pushHistory(s);
        const delta = direction === "cw" ? 90 : -90;
        for (const page of targets) {
          page.rotation = normalizeRotation(page.rotation + delta);
        }
      }),

    deletePages: (pageIds) =>
      set((s) => {
        const ids = new Set(pageIds);
        const removed = new Set<number>();
        s.pages.forEach((p, i) => {
          if (ids.has(p.pageId)) removed.add(i);
        });
        // Nothing to do, or it would leave the PDF with no pages.
        if (removed.size === 0 || s.pages.length - removed.size < 1) return;

        pushHistory(s);

        // Old position → new position, for everything that survives.
        const remap = new Map<number, number>();
        let next = 0;
        for (let i = 0; i < s.pages.length; i++) {
          if (!removed.has(i)) remap.set(i, next++);
        }

        s.pages = s.pages.filter((_, i) => !removed.has(i));
        for (const g of s.groups) {
          g.pageIndices = g.pageIndices
            .filter((i) => remap.has(i))
            .map((i) => remap.get(i)!);
        }
        const nextSelected = new Set<number>();
        for (const i of s.selectedPageIndices) {
          const mapped = remap.get(i);
          if (mapped !== undefined) nextSelected.add(mapped);
        }
        s.selectedPageIndices = nextSelected;
      }),

    rotatePage: (pageId, direction) => get().rotatePages([pageId], direction),

    deletePage: (pageId) => get().deletePages([pageId]),

    undo: () =>
      set((s) => {
        const snap = s.undoStack.pop();
        if (!snap) return;
        s.redoStack.push(snapshot(s));
        restore(s, snap);
        s.historyCoalesce = null;
      }),

    redo: () =>
      set((s) => {
        const snap = s.redoStack.pop();
        if (!snap) return;
        s.undoStack.push(snapshot(s));
        restore(s, snap);
        s.historyCoalesce = null;
      }),

    // A successful Save has just baked pending rotations/deletions into the
    // source file on disk, so the file's page order now matches `pages`
    // exactly — reset originalIndex to position and rotation to 0, and drop
    // the undo/redo history since it referred to a file layout that no
    // longer exists. Bump reloadToken so renderers re-read the new bytes.
    commitSave: () =>
      set((s) => {
        s.pages = s.pages.map((p, i) => ({
          ...p,
          originalIndex: i,
          rotation: 0,
        }));
        if (s.loadedPdf) s.loadedPdf.totalPages = s.pages.length;
        s.undoStack = [];
        s.redoStack = [];
        s.historyCoalesce = null;
        s.reloadToken += 1;
      }),

    setSelectedPageIndices: (indices) =>
      set((s) => {
        s.selectedPageIndices = indices;
      }),

    togglePageSelection: (index) =>
      set((s) => {
        const next = new Set(s.selectedPageIndices);
        if (next.has(index)) next.delete(index);
        else next.add(index);
        s.selectedPageIndices = next;
      }),

    clearSelection: () =>
      set((s) => {
        s.selectedPageIndices = new Set();
      }),

    addGroup: (name) => {
      const group = makeGroup(get().groups.length, name);
      set((s) => {
        pushHistory(s);
        s.groups.push(group);
      });
      return group;
    },

    createGroupFromPages: (pageIndices) => {
      const group = makeGroup(get().groups.length);
      set((s) => {
        pushHistory(s);
        for (const g of s.groups) {
          g.pageIndices = g.pageIndices.filter((p) => !pageIndices.includes(p));
        }
        s.groups.push({
          ...group,
          pageIndices: [...new Set(pageIndices)].sort((a, b) => a - b),
        });
      });
      return group;
    },

    removeGroup: (id) =>
      set((s) => {
        if (!s.groups.some((g) => g.id === id)) return;
        pushHistory(s);
        s.groups = s.groups.filter((g) => g.id !== id);
      }),

    updateGroup: (id, updates) =>
      set((s) => {
        const g = s.groups.find((g) => g.id === id);
        if (!g || !hasChanges(g, updates)) return;
        pushHistory(s, colorCoalesceKey("group", id, updates));
        Object.assign(g, updates);
      }),

    assignPagesToGroup: (groupId, pageIndices) =>
      set((s) => {
        const target = s.groups.find((g) => g.id === groupId);
        if (!target) return;
        const ids = new Set(pageIndices);
        const inOtherGroup = s.groups.some(
          (g) => g.id !== groupId && g.pageIndices.some((p) => ids.has(p)),
        );
        const missingFromTarget = pageIndices.some(
          (p) => !target.pageIndices.includes(p),
        );
        if (!inOtherGroup && !missingFromTarget) return;
        pushHistory(s);
        // Remove pages from any existing groups first
        for (const g of s.groups) {
          g.pageIndices = g.pageIndices.filter((p) => !pageIndices.includes(p));
        }
        const combined = new Set([...target.pageIndices, ...pageIndices]);
        target.pageIndices = [...combined].sort((a, b) => a - b);
      }),

    unassignPages: (pageIndices) =>
      set((s) => {
        if (!anyGroupHasPage(s.groups, new Set(pageIndices))) return;
        pushHistory(s);
        for (const g of s.groups) {
          g.pageIndices = g.pageIndices.filter((p) => !pageIndices.includes(p));
        }
      }),

    removePagesFromGroups: (pageIndices) =>
      set((s) => {
        if (!anyGroupHasPage(s.groups, new Set(pageIndices))) return;
        pushHistory(s);
        const emptied = new Set(
          s.groups
            .filter(
              (g) =>
                g.pageIndices.length > 0 &&
                g.pageIndices.every((p) => pageIndices.includes(p)),
            )
            .map((g) => g.id),
        );
        for (const g of s.groups) {
          g.pageIndices = g.pageIndices.filter((p) => !pageIndices.includes(p));
        }
        s.groups = s.groups.filter((g) => !emptied.has(g.id));
      }),

    getGroupForPage: (pageIndex) => {
      return get().groups.find((g) => g.pageIndices.includes(pageIndex));
    },

    addMetaGroup: (name) => {
      const existingCount = get().metaGroups.length;
      // Offset from group colors so meta groups get visually distinct defaults
      const color = GROUP_COLORS[(existingCount + 4) % GROUP_COLORS.length];
      const metaGroup: MetaGroup = {
        id: nextMetaGroupId(),
        name: name ?? `Group ${existingCount + 1}`,
        color,
      };
      set((s) => {
        pushHistory(s);
        s.metaGroups.push(metaGroup);
      });
      return metaGroup;
    },

    removeMetaGroup: (id) =>
      set((s) => {
        if (!s.metaGroups.some((mg) => mg.id === id)) return;
        pushHistory(s);
        s.metaGroups = s.metaGroups.filter((mg) => mg.id !== id);
        // Unassign all groups from this meta group
        for (const g of s.groups) {
          if (g.metaGroupId === id) g.metaGroupId = null;
        }
      }),

    updateMetaGroup: (id, updates) =>
      set((s) => {
        const mg = s.metaGroups.find((mg) => mg.id === id);
        if (!mg || !hasChanges(mg, updates)) return;
        pushHistory(s, colorCoalesceKey("meta-group", id, updates));
        Object.assign(mg, updates);
      }),

    setGroupMetaGroup: (groupId, metaGroupId) =>
      set((s) => {
        const g = s.groups.find((g) => g.id === groupId);
        if (!g || g.metaGroupId === metaGroupId) return;
        pushHistory(s);
        g.metaGroupId = metaGroupId;
      }),

    setOutputFiles: (files) =>
      set((s) => {
        s.outputFiles = files;
      }),

    updateOutputFile: (groupId, updates) =>
      set((s) => {
        const f = s.outputFiles.find((f) => f.groupId === groupId);
        if (f) Object.assign(f, updates);
      }),

    setSaveDirectory: (dir) =>
      set((s) => {
        s.saveDirectory = dir;
      }),

    setProcessingProgress: (current, total) =>
      set((s) => {
        s.processingCurrent = current;
        s.processingTotal = total;
        s.processingProgress = total > 0 ? current / total : 0;
      }),

    setOutputFilePaths: (paths) =>
      set((s) => {
        s.outputFilePaths = paths;
      }),

    setError: (msg) =>
      set((s) => {
        s.errorMessage = msg;
        s.phase = "error";
      }),

    setTourActive: (active) =>
      set((s) => {
        s.tourActive = active;
      }),

    setTourStepIndex: (index) =>
      set((s) => {
        s.tourStepIndex = index;
      }),

    reset: () =>
      set(() => ({
        ...initialState,
        selectedPageIndices: new Set<number>(),
        metaGroups: [],
      })),
  })),
);
