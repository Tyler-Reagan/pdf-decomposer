// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { usePdfStore } from "../../store/usePdfStore";
import type { PageState } from "../../types/pdf";
import { PageSelector } from "./index";
import { GroupPanel } from "./GroupPanel";

const renderStore = vi.hoisted(() => ({
  subscribeThumb: () => () => {},
  getThumb: () => null,
  getThumbError: () => null,
  setThumbVisible: () => {},
  requestThumb: () => {},
  subscribePreview: () => () => {},
  getPreview: () => null,
  getPreviewError: () => null,
  requestPreview: () => {},
}));

vi.mock("../../components/PdfPreview", () => ({ PdfPreview: () => null }));
vi.mock("../../lib/PdfRenderProvider", () => ({
  usePdfRender: () => renderStore,
}));

const pages: PageState[] = [0, 1, 2].map((i) => ({
  pageId: `p${i}`,
  originalIndex: i,
  rotation: 0,
}));

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
      root = null;
      rootMargin = "";
      thresholds = [];
    },
  );
  Element.prototype.scrollIntoView = vi.fn();
  usePdfStore.setState({
    loadedPdf: {
      filePath: "/tmp/test.pdf",
      fileName: "test.pdf",
      totalPages: 3,
      fileSizeBytes: 100,
      isTemporaryCopy: false,
    },
    pages,
    groups: [],
    metaGroups: [],
    selectedPageIndices: new Set(),
    undoStack: [],
    redoStack: [],
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PageSelector grid accessibility", () => {
  it("exposes listbox/option semantics with names and selection state", async () => {
    render(<PageSelector />);
    const listbox = screen.getByRole("listbox", { name: "PDF pages" });
    expect(listbox.getAttribute("aria-multiselectable")).toBe("true");
    expect(listbox.getAttribute("aria-activedescendant")).toBe("page-option-0");
    const options = screen.getAllByRole("option");
    expect(options.map((o) => o.getAttribute("aria-label"))).toEqual([
      "Page 1",
      "Page 2",
      "Page 3",
    ]);
    expect(options[0].getAttribute("aria-selected")).toBe("false");

    fireEvent.mouseDown(options[1], { button: 0 });
    expect(document.activeElement).toBe(listbox);
    expect(usePdfStore.getState().selectedPageIndices).toEqual(new Set([1]));
    expect(options[1].getAttribute("aria-selected")).toBe("true");
    await waitFor(() =>
      expect(listbox.getAttribute("aria-activedescendant")).toBe(
        "page-option-1",
      ),
    );
  });

  it("cancels a pending click preview timer when arrowing immediately", () => {
    vi.useFakeTimers();
    try {
      render(<PageSelector />);
      const listbox = screen.getByRole("listbox", { name: "PDF pages" });
      const options = screen.getAllByRole("option");

      fireEvent.mouseDown(options[1], { button: 0 });
      fireEvent.keyDown(listbox, { key: "ArrowRight" });
      act(() => {
        vi.advanceTimersByTime(200);
      });

      expect(listbox.getAttribute("aria-activedescendant")).toBe(
        "page-option-2",
      );
      expect(usePdfStore.getState().selectedPageIndices).toEqual(new Set([2]));
    } finally {
      vi.useRealTimers();
    }
  });

  it("moves with arrow keys and opens the page menu from the keyboard", async () => {
    render(<PageSelector />);
    const listbox = screen.getByRole("listbox", { name: "PDF pages" });
    listbox.focus();

    fireEvent.keyDown(listbox, { key: "ArrowRight" });
    expect(usePdfStore.getState().selectedPageIndices).toEqual(new Set([1]));
    expect(listbox.getAttribute("aria-activedescendant")).toBe("page-option-1");

    fireEvent.keyDown(listbox, { key: "ArrowRight", shiftKey: true });
    expect(usePdfStore.getState().selectedPageIndices).toEqual(new Set([1, 2]));

    fireEvent.keyDown(listbox, { key: "ContextMenu" });
    const menu = await screen.findByRole("menu", { name: "Page actions" });
    expect(menu).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /rotate left/i })).toBeTruthy();
    fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: "Page actions" })).toBeNull(),
    );
  });

  it("marks the preview/grid divider as a separator", () => {
    render(<PageSelector />);
    const separator = screen.getByRole("separator", {
      name: "Resize preview and page grid",
    });
    expect(separator.getAttribute("aria-orientation")).toBe("vertical");
  });
});

describe("GroupPanel accessibility", () => {
  const meta = { id: "m1", name: "Output Set", color: "#6366f1" };
  const group = {
    id: "g1",
    name: "Group A",
    color: "#10b981",
    pageIndices: [0],
    metaGroupId: null,
  };

  beforeEach(() => {
    usePdfStore.setState({ groups: [group], metaGroups: [meta] });
  });

  it("moves a file to a group through the labelled menu", async () => {
    const user = userEvent.setup();
    render(<GroupPanel />);
    const trigger = screen.getByRole("button", { name: "Move to group" });
    await user.click(trigger);
    expect(screen.getByRole("menu", { name: "Move to group" })).toBeTruthy();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");

    await user.click(screen.getByRole("menuitem", { name: /output set/i }));
    expect(usePdfStore.getState().groups[0].metaGroupId).toBe("m1");
    expect(screen.queryByRole("menu", { name: "Move to group" })).toBeNull();
  });

  it("focuses the first menu item, navigates with arrows, and restores trigger focus on Escape", async () => {
    const user = userEvent.setup();
    const secondMeta = { id: "m2", name: "Second Set", color: "#f59e0b" };
    usePdfStore.setState({ groups: [group], metaGroups: [meta, secondMeta] });
    render(<GroupPanel />);
    const trigger = screen.getByRole("button", { name: "Move to group" });
    trigger.focus();
    await user.keyboard("{Enter}");
    const menu = screen.getByRole("menu", { name: "Move to group" });
    const first = screen.getByRole("menuitem", { name: /output set/i });
    const second = screen.getByRole("menuitem", { name: /second set/i });
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement).toBe(second);
    fireEvent.keyDown(menu, { key: "Home" });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(menu, { key: "ArrowUp" });
    expect(document.activeElement).toBe(second);
    fireEvent.keyDown(menu, { key: "End" });
    expect(document.activeElement).toBe(second);

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: "Move to group" })).toBeNull(),
    );
    expect(document.activeElement).toBe(trigger);
  });

  it("renames with F2 and cancels with Escape", async () => {
    const user = userEvent.setup();
    render(<GroupPanel />);
    const nameButton = screen.getByRole("button", { name: "Group A" });
    nameButton.focus();
    await user.keyboard("{F2}");
    const input = screen.getByRole("textbox", {
      name: "Rename output file Group A",
    });
    expect(input).toBeTruthy();
    await user.clear(input);
    await user.type(input, "Renamed");
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(
        screen.queryByRole("textbox", { name: "Rename output file Group A" }),
      ).toBeNull(),
    );
    expect(usePdfStore.getState().groups[0].name).toBe("Group A");
  });

  it("focuses the first checkbox and restores trigger focus on Escape", async () => {
    const user = userEvent.setup();
    usePdfStore.setState({ groups: [group], metaGroups: [meta] });
    render(<GroupPanel />);
    const trigger = screen.getByRole("button", {
      name: "Add or remove output files",
    });
    trigger.focus();
    await user.keyboard("{Enter}");
    expect(
      screen.getByRole("dialog", { name: "Output files in this group" }),
    ).toBeTruthy();
    const checkbox = screen.getByRole("checkbox", { name: /Group A/i });
    expect(document.activeElement).toBe(checkbox);

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Output files in this group" }),
      ).toBeNull(),
    );
    expect(document.activeElement).toBe(trigger);
  });

  it("opens the meta-group checklist dialog and applies membership changes", async () => {
    const user = userEvent.setup();
    const ungrouped = { ...group, metaGroupId: null };
    usePdfStore.setState({ groups: [ungrouped], metaGroups: [meta] });
    render(<GroupPanel />);

    const trigger = screen.getByRole("button", {
      name: "Add or remove output files",
    });
    await user.click(trigger);
    expect(
      screen.getByRole("dialog", { name: "Output files in this group" }),
    ).toBeTruthy();
    const checkbox = screen.getByRole("checkbox", { name: /Group A/i });
    await user.click(checkbox);
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(usePdfStore.getState().groups[0].metaGroupId).toBe("m1");
  });
});
