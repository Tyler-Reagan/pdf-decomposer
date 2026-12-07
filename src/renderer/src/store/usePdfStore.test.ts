import { describe, it, expect, beforeEach } from "vitest";
import {
  usePdfStore,
  selectHasUnsavedPageEdits,
  selectHasUnsavedWork,
} from "./usePdfStore";
import { GROUP_COLORS } from "../types/pdf";

function resetStore(): void {
  usePdfStore.getState().reset();
}

describe("usePdfStore pending page edits", () => {
  beforeEach(() => {
    resetStore();
  });

  it("setLoadedPdf initializes pages from totalPages with zero rotation", () => {
    usePdfStore.getState().setLoadedPdf({
      filePath: "/tmp/a.pdf",
      fileName: "a.pdf",
      totalPages: 3,
      fileSizeBytes: 100,
      isTemporaryCopy: false,
    });

    const { pages } = usePdfStore.getState();
    expect(pages).toEqual([
      { pageId: "page-0", originalIndex: 0, rotation: 0 },
      { pageId: "page-1", originalIndex: 1, rotation: 0 },
      { pageId: "page-2", originalIndex: 2, rotation: 0 },
    ]);
  });

  function loadThreePages(): void {
    usePdfStore.getState().setLoadedPdf({
      filePath: "/tmp/a.pdf",
      fileName: "a.pdf",
      totalPages: 3,
      fileSizeBytes: 100,
      isTemporaryCopy: false,
    });
  }

  it("rotatePage cw cycles rotation by 90 and wraps at 360", () => {
    loadThreePages();
    const { rotatePage } = usePdfStore.getState();
    rotatePage("page-1", "cw");
    expect(usePdfStore.getState().pages[1].rotation).toBe(90);
    rotatePage("page-1", "cw");
    rotatePage("page-1", "cw");
    rotatePage("page-1", "cw");
    expect(usePdfStore.getState().pages[1].rotation).toBe(0);
  });

  it("rotatePage ccw wraps negative rotation to 270", () => {
    loadThreePages();
    usePdfStore.getState().rotatePage("page-0", "ccw");
    expect(usePdfStore.getState().pages[0].rotation).toBe(270);
  });

  it("deletePage splices the page and renumbers group/selection indices above it", () => {
    loadThreePages();
    const { addGroup, assignPagesToGroup, setSelectedPageIndices, deletePage } =
      usePdfStore.getState();
    const group = addGroup("g");
    assignPagesToGroup(group.id, [0, 1, 2]);
    setSelectedPageIndices(new Set([1, 2]));

    deletePage("page-1"); // position 1

    const s = usePdfStore.getState();
    expect(s.pages.map((p) => p.pageId)).toEqual(["page-0", "page-2"]);
    expect(s.groups[0].pageIndices).toEqual([0, 1]); // 0 stays, 2 -> 1, deleted one dropped
    expect(s.selectedPageIndices).toEqual(new Set([1])); // 1 dropped, 2 -> 1
  });

  it("deletePage is a no-op when only one page remains", () => {
    usePdfStore.getState().setLoadedPdf({
      filePath: "/tmp/a.pdf",
      fileName: "a.pdf",
      totalPages: 1,
      fileSizeBytes: 100,
      isTemporaryCopy: false,
    });
    usePdfStore.getState().deletePage("page-0");
    expect(usePdfStore.getState().pages).toHaveLength(1);
  });

  it("undo reverts the last rotate/delete and redo reapplies it", () => {
    loadThreePages();
    const { rotatePage, deletePage, undo, redo } = usePdfStore.getState();
    rotatePage("page-0", "cw");
    deletePage("page-1");

    undo();
    let s = usePdfStore.getState();
    expect(s.pages.map((p) => p.pageId)).toEqual([
      "page-0",
      "page-1",
      "page-2",
    ]);
    expect(s.pages[0].rotation).toBe(90);

    undo();
    s = usePdfStore.getState();
    expect(s.pages[0].rotation).toBe(0);

    redo();
    s = usePdfStore.getState();
    expect(s.pages[0].rotation).toBe(90);

    redo();
    s = usePdfStore.getState();
    expect(s.pages.map((p) => p.pageId)).toEqual(["page-0", "page-2"]);
  });

  it("a new rotate/delete action clears the redo stack", () => {
    loadThreePages();
    const { rotatePage, undo, redo } = usePdfStore.getState();
    rotatePage("page-0", "cw");
    undo();
    expect(usePdfStore.getState().redoStack).toHaveLength(1);

    rotatePage("page-2", "cw");
    expect(usePdfStore.getState().redoStack).toHaveLength(0);
    redo(); // no-op, nothing to redo
    expect(usePdfStore.getState().pages[0].rotation).toBe(0);
  });

  it("setLoadedPdf clears the undo/redo stacks", () => {
    loadThreePages();
    usePdfStore.getState().rotatePage("page-0", "cw");
    expect(usePdfStore.getState().undoStack).toHaveLength(1);

    loadThreePages();
    expect(usePdfStore.getState().undoStack).toHaveLength(0);
    expect(usePdfStore.getState().redoStack).toHaveLength(0);
  });

  it("commitSave resets rotation deltas and originalIndex to position, clears history, and bumps reloadToken", () => {
    loadThreePages();
    const { rotatePage, deletePage, commitSave } = usePdfStore.getState();
    rotatePage("page-2", "cw");
    deletePage("page-0"); // page-1, page-2 remain at positions 0, 1
    const tokenBefore = usePdfStore.getState().reloadToken;

    commitSave();

    const s = usePdfStore.getState();
    expect(s.pages).toEqual([
      { pageId: "page-1", originalIndex: 0, rotation: 0 },
      { pageId: "page-2", originalIndex: 1, rotation: 0 },
    ]);
    expect(s.undoStack).toHaveLength(0);
    expect(s.redoStack).toHaveLength(0);
    expect(s.reloadToken).toBe(tokenBefore + 1);
  });

  it("commitSave syncs loadedPdf.totalPages to the saved page count so dirty clears", () => {
    loadThreePages();
    const { deletePage, commitSave } = usePdfStore.getState();
    deletePage("page-0"); // 2 pages remain
    expect(selectHasUnsavedPageEdits(usePdfStore.getState())).toBe(true);

    commitSave();

    const s = usePdfStore.getState();
    expect(s.loadedPdf?.totalPages).toBe(s.pages.length);
    expect(selectHasUnsavedPageEdits(s)).toBe(false);
  });

  it("commitSave after a rotate leaves nothing unsaved", () => {
    loadThreePages();
    usePdfStore.getState().rotatePage("page-1", "cw");
    expect(selectHasUnsavedPageEdits(usePdfStore.getState())).toBe(true);

    usePdfStore.getState().commitSave();

    expect(selectHasUnsavedPageEdits(usePdfStore.getState())).toBe(false);
  });
});

function loadPages(totalPages: number): void {
  usePdfStore.getState().setLoadedPdf({
    filePath: "/tmp/a.pdf",
    fileName: "a.pdf",
    totalPages,
    fileSizeBytes: 100,
    isTemporaryCopy: false,
  });
}

describe("usePdfStore unified undo history", () => {
  beforeEach(() => {
    resetStore();
    loadPages(5);
  });

  it("undo after rotate → group edit undoes only the group edit", () => {
    const { rotatePage, createGroupFromPages, undo } = usePdfStore.getState();
    rotatePage("page-0", "cw");
    createGroupFromPages([1, 2]);

    undo();

    const s = usePdfStore.getState();
    expect(s.groups).toEqual([]);
    expect(s.pages[0].rotation).toBe(90);
  });

  it("undo after removeMetaGroup restores the meta group and its membership", () => {
    const { addGroup, addMetaGroup, setGroupMetaGroup, removeMetaGroup, undo } =
      usePdfStore.getState();
    const g = addGroup("g");
    const mg = addMetaGroup("folder");
    setGroupMetaGroup(g.id, mg.id);

    removeMetaGroup(mg.id);
    expect(usePdfStore.getState().groups[0].metaGroupId).toBeNull();

    undo();

    const s = usePdfStore.getState();
    expect(s.metaGroups.map((m) => m.id)).toEqual([mg.id]);
    expect(s.groups[0].metaGroupId).toBe(mg.id);
    // no dangling reference: every metaGroupId points at an existing one
    for (const group of s.groups) {
      if (group.metaGroupId) {
        expect(s.metaGroups.some((m) => m.id === group.metaGroupId)).toBe(true);
      }
    }
  });

  it("batch-rotating 3 pages is one undo entry", () => {
    const { rotatePages, undo } = usePdfStore.getState();
    rotatePages(["page-0", "page-2", "page-4"], "cw");
    expect(usePdfStore.getState().undoStack).toHaveLength(1);
    expect(usePdfStore.getState().pages.map((p) => p.rotation)).toEqual([
      90, 0, 90, 0, 90,
    ]);

    undo();
    expect(usePdfStore.getState().pages.every((p) => p.rotation === 0)).toBe(
      true,
    );
  });

  it("batch delete renumbers groups and selection once, as one entry", () => {
    const { createGroupFromPages, setSelectedPageIndices, deletePages } =
      usePdfStore.getState();
    createGroupFromPages([0, 2, 4]);
    setSelectedPageIndices(new Set([1, 3, 4]));
    const before = usePdfStore.getState().undoStack.length;

    deletePages(["page-1", "page-3"]); // positions 1, 3

    const s = usePdfStore.getState();
    expect(s.undoStack).toHaveLength(before + 1);
    expect(s.pages.map((p) => p.pageId)).toEqual([
      "page-0",
      "page-2",
      "page-4",
    ]);
    expect(s.groups[0].pageIndices).toEqual([0, 1, 2]);
    expect(s.selectedPageIndices).toEqual(new Set([2]));
  });

  it("deletePages refuses to delete every page", () => {
    usePdfStore
      .getState()
      .deletePages(["page-0", "page-1", "page-2", "page-3", "page-4"]);
    const s = usePdfStore.getState();
    expect(s.pages).toHaveLength(5);
    expect(s.undoStack).toHaveLength(0);
  });

  it("rotate cw then ccw is not dirty", () => {
    const { rotatePage } = usePdfStore.getState();
    rotatePage("page-3", "cw");
    rotatePage("page-3", "ccw");
    expect(selectHasUnsavedPageEdits(usePdfStore.getState())).toBe(false);
    expect(usePdfStore.getState().undoStack).toHaveLength(2);
  });

  it("a group edit alone is not a dirty page edit, but is unsaved work", () => {
    usePdfStore.getState().createGroupFromPages([0]);
    const s = usePdfStore.getState();
    expect(selectHasUnsavedPageEdits(s)).toBe(false);
    expect(selectHasUnsavedWork(s)).toBe(true);
  });

  it("an empty group is not unsaved work", () => {
    usePdfStore.getState().addGroup();
    expect(selectHasUnsavedWork(usePdfStore.getState())).toBe(false);
  });

  it("caps the undo stack at 100 entries, dropping the oldest", () => {
    const { rotatePage, undo } = usePdfStore.getState();
    for (let i = 0; i < 101; i++) rotatePage("page-0", "cw"); // ends at 90
    expect(usePdfStore.getState().undoStack).toHaveLength(100);

    for (let i = 0; i < 100; i++) undo();
    // the very first rotation (0 → 90) fell off the stack
    expect(usePdfStore.getState().pages[0].rotation).toBe(90);
    expect(usePdfStore.getState().undoStack).toHaveLength(0);
  });

  it("coalesces consecutive color edits of the same group into one entry", () => {
    const { addGroup, updateGroup, undo } = usePdfStore.getState();
    const g = addGroup("g");
    const original = g.color;
    const before = usePdfStore.getState().undoStack.length;

    updateGroup(g.id, { color: "#111111" });
    updateGroup(g.id, { color: "#222222" });
    updateGroup(g.id, { color: "#333333" });
    expect(usePdfStore.getState().undoStack).toHaveLength(before + 1);

    updateGroup(g.id, { name: "renamed" });
    expect(usePdfStore.getState().undoStack).toHaveLength(before + 2);

    undo(); // name
    undo(); // the whole color drag
    expect(usePdfStore.getState().groups[0].color).toBe(original);
  });

  it("undo then redo restores groups and meta groups", () => {
    const { addMetaGroup, undo, redo } = usePdfStore.getState();
    addMetaGroup("folder");
    undo();
    expect(usePdfStore.getState().metaGroups).toEqual([]);
    redo();
    expect(usePdfStore.getState().metaGroups.map((m) => m.name)).toEqual([
      "folder",
    ]);
  });
});

describe("usePdfStore groups", () => {
  beforeEach(() => {
    resetStore();
    loadPages(4);
  });

  it("assignPagesToGroup moves pages out of their previous group", () => {
    const { addGroup, assignPagesToGroup } = usePdfStore.getState();
    const a = addGroup("a");
    const b = addGroup("b");
    assignPagesToGroup(a.id, [0, 1, 2]);
    assignPagesToGroup(b.id, [1, 3]);

    const [ga, gb] = usePdfStore.getState().groups;
    expect(ga.pageIndices).toEqual([0, 2]);
    expect(gb.pageIndices).toEqual([1, 3]);
  });

  it("removeMetaGroup unassigns its member groups", () => {
    const { addGroup, addMetaGroup, setGroupMetaGroup, removeMetaGroup } =
      usePdfStore.getState();
    const a = addGroup("a");
    const b = addGroup("b");
    const mg = addMetaGroup();
    setGroupMetaGroup(a.id, mg.id);
    setGroupMetaGroup(b.id, mg.id);

    removeMetaGroup(mg.id);

    const s = usePdfStore.getState();
    expect(s.metaGroups).toEqual([]);
    expect(s.groups.map((g) => g.metaGroupId)).toEqual([null, null]);
  });

  it("addGroup cycles through the palette and numbers default names", () => {
    const { addGroup } = usePdfStore.getState();
    const made = Array.from({ length: GROUP_COLORS.length + 1 }, () =>
      addGroup(),
    );
    expect(made.map((g) => g.color)).toEqual([
      ...GROUP_COLORS,
      GROUP_COLORS[0],
    ]);
    expect(made[0].name).toBe("Output 1");
    expect(made[GROUP_COLORS.length].name).toBe(
      `Output ${GROUP_COLORS.length + 1}`,
    );
  });

  it("removePagesFromGroups deletes groups it empties, as one entry", () => {
    const { createGroupFromPages, removePagesFromGroups, undo } =
      usePdfStore.getState();
    createGroupFromPages([0, 1]);
    createGroupFromPages([2, 3]);
    const before = usePdfStore.getState().undoStack.length;

    removePagesFromGroups([0, 1, 2]);

    let s = usePdfStore.getState();
    expect(s.undoStack).toHaveLength(before + 1);
    expect(s.groups.map((g) => g.pageIndices)).toEqual([[3]]);

    undo();
    s = usePdfStore.getState();
    expect(s.groups.map((g) => g.pageIndices)).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });

  it("does not record undo entries for group edits that change nothing", () => {
    const {
      addGroup,
      assignPagesToGroup,
      unassignPages,
      removePagesFromGroups,
      updateGroup,
      setGroupMetaGroup,
    } = usePdfStore.getState();
    const g = addGroup("g");
    assignPagesToGroup(g.id, [0, 1]);
    const before = usePdfStore.getState().undoStack.length;

    // Same assignment, a page that isn't in any group, no removed pages,
    // an identical name, and the same meta group: all no-ops.
    assignPagesToGroup(g.id, [0, 1]);
    unassignPages([4]);
    removePagesFromGroups([4]);
    updateGroup(g.id, { name: g.name });
    setGroupMetaGroup(g.id, null);

    expect(usePdfStore.getState().undoStack).toHaveLength(before);
  });
});

describe("usePdfStore session state", () => {
  beforeEach(resetStore);

  it("setLoadedPdf clears leftovers from a previous run", () => {
    const s0 = usePdfStore.getState();
    s0.setOutputFilePaths(["/out/a.pdf"]);
    s0.setProcessingProgress(2, 5);
    s0.setError("boom");

    loadPages(2);

    const s = usePdfStore.getState();
    expect(s.errorMessage).toBe("");
    expect(s.outputFilePaths).toEqual([]);
    expect(s.processingCurrent).toBe(0);
    expect(s.processingTotal).toBe(0);
    expect(s.processingProgress).toBe(0);
  });

  it("setLoadedPdfPath points the document at the Save As target", () => {
    usePdfStore.getState().setLoadedPdf({
      filePath: "/tmp/pdf-decomposer-x/a.pdf",
      fileName: "a.pdf",
      totalPages: 1,
      fileSizeBytes: 1,
      isTemporaryCopy: true,
    });
    usePdfStore.getState().setLoadedPdfPath("/Users/me/b.pdf", "b.pdf", 4321);
    expect(usePdfStore.getState().loadedPdf).toMatchObject({
      filePath: "/Users/me/b.pdf",
      fileName: "b.pdf",
      fileSizeBytes: 4321,
      isTemporaryCopy: false,
    });
  });
});
