// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { DropZone } from "./index";
import { usePdfStore } from "../../store/usePdfStore";
import type { PdfInfo } from "../../../../shared/types";

const api = {
  openPdfDialog: vi.fn(),
  getPdfInfo: vi.fn(),
};

beforeEach(() => {
  usePdfStore.getState().reset();
  api.openPdfDialog.mockReset();
  api.getPdfInfo.mockReset();
  vi.stubGlobal("electronAPI", api);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("DropZone keyboard accessibility", () => {
  it("opens the file picker on Enter and Space", async () => {
    api.openPdfDialog.mockResolvedValue(null);
    render(<DropZone />);
    const dropZone = screen.getByRole("button", {
      name: "Choose a PDF file",
    });

    fireEvent.keyDown(dropZone, { key: "Enter" });
    await waitFor(() => expect(api.openPdfDialog).toHaveBeenCalledTimes(1));
    fireEvent.keyDown(dropZone, { key: " " });
    await waitFor(() => expect(api.openPdfDialog).toHaveBeenCalledTimes(2));
  });

  it("ignores Enter and Space while loading and is not tabbable", async () => {
    let resolveInfo: ((info: PdfInfo) => void) | undefined;
    const infoPromise = new Promise<PdfInfo>((resolve) => {
      resolveInfo = resolve;
    });
    api.openPdfDialog.mockResolvedValue("/tmp/a.pdf");
    api.getPdfInfo.mockReturnValue(infoPromise);
    render(<DropZone />);
    const dropZone = screen.getByRole("button", {
      name: "Choose a PDF file",
    });

    fireEvent.keyDown(dropZone, { key: "Enter" });
    await waitFor(() =>
      expect(dropZone.getAttribute("aria-busy")).toBe("true"),
    );
    expect(dropZone.tabIndex).toBe(-1);

    fireEvent.keyDown(dropZone, { key: " " });
    fireEvent.keyDown(dropZone, { key: "Enter" });
    expect(api.openPdfDialog).toHaveBeenCalledTimes(1);

    resolveInfo?.({ pageCount: 1, fileSizeBytes: 10 });
    await waitFor(() => expect(dropZone.getAttribute("aria-busy")).toBeNull());
  });
});
