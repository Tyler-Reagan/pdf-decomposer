import type {
  HistorySnapshot,
  MetaGroup,
  PageGroup,
  PageState,
} from "../../types/pdf";
import { GROUP_COLORS } from "../../types/pdf";
import type { PdfStore, PdfStoreSlice } from "../usePdfStore";
import {
  anyGroupHasPage,
  colorCoalesceKey,
  hasChanges,
  pushHistory,
  restore,
  snapshot,
} from "../history";
import { pruneOutputConfigState } from "./output";

let groupIdCounter = 0;
const nextGroupId = (): string => `group-${++groupIdCounter}`;

let metaGroupIdCounter = 0;
const nextMetaGroupId = (): string => `meta-group-${++metaGroupIdCounter}`;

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

export interface DocumentSlice {
  // Pending page edits (rotate/delete), see #5
  pages: PageState[];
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
}

export const createDocumentSlice: PdfStoreSlice<DocumentSlice> = (
  set,
  get,
) => ({
  pages: [],
  undoStack: [],
  redoStack: [],
  historyCoalesce: null,
  selectedPageIndices: new Set<number>(),
  groups: [],
  metaGroups: [],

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
      pruneOutputConfigState(
        s,
        s.groups.map((g) => g.id),
        s.metaGroups.map((mg) => mg.id),
      );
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
      // Removals here delete groups too, so drop their output config.
      pruneOutputConfigState(
        s,
        s.groups.map((g) => g.id),
        s.metaGroups.map((mg) => mg.id),
      );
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
      pruneOutputConfigState(
        s,
        s.groups.map((g) => g.id),
        s.metaGroups.map((mg) => mg.id),
      );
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
});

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
