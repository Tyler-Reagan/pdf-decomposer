import { describe, it, expect } from "vitest";
import * as path from "path";
import type { SavePdfParams, SavePdfResult } from "../../shared/types";
import {
  runSavePdf,
  saveAsDefaultName,
  withPdfExtension,
  type SaveDialogRequest,
  type SaveFlowDeps,
} from "./save-flow";

const params: SavePdfParams = {
  sourcePath: "/tmp/pdf-decomposer-x/Report.pdf",
  pages: [{ originalIndex: 0, rotationDelta: 0 }],
};

function makeDeps(overrides: Partial<SaveFlowDeps> = {}) {
  const calls = {
    dialogs: [] as SaveDialogRequest[],
    saves: [] as { dest?: string }[],
    approved: [] as string[],
  };
  const deps: SaveFlowDeps = {
    isTemporary: () => true,
    originalNameFor: () => undefined,
    documentsDir: "/Users/me/Documents",
    showSaveDialog: async (options) => {
      calls.dialogs.push(options);
      return { canceled: false, filePath: "/Users/me/Documents/chosen.pdf" };
    },
    savePdf: async (_p, destPath): Promise<SavePdfResult> => {
      calls.saves.push({ dest: destPath });
      return { success: true, savedPath: destPath };
    },
    approveFile: (p) => calls.approved.push(p),
    fileExists: async () => false,
    ...overrides,
  };
  return { deps, calls };
}

describe("withPdfExtension", () => {
  it("appends .pdf to an extensionless path", () => {
    expect(withPdfExtension("/tmp/report")).toBe("/tmp/report.pdf");
    expect(withPdfExtension("/tmp/report.txt")).toBe("/tmp/report.txt.pdf");
  });

  it("keeps an existing .pdf extension, case-insensitively", () => {
    expect(withPdfExtension("/tmp/report.pdf")).toBe("/tmp/report.pdf");
    expect(withPdfExtension("/tmp/report.PDF")).toBe("/tmp/report.PDF");
  });
});

describe("saveAsDefaultName", () => {
  it("uses the original dropped name", () => {
    expect(saveAsDefaultName("Holiday Photos.pdf", params.sourcePath)).toBe(
      "Holiday Photos.pdf",
    );
  });

  it("adds .pdf and strips any folder part", () => {
    expect(saveAsDefaultName("../../evil", params.sourcePath)).toBe("evil.pdf");
  });

  it("falls back to the source basename", () => {
    expect(saveAsDefaultName(undefined, params.sourcePath)).toBe("Report.pdf");
    expect(saveAsDefaultName("   ", params.sourcePath)).toBe("Report.pdf");
  });
});

describe("runSavePdf", () => {
  it("saves in place without a dialog for the user's own file", async () => {
    const { deps, calls } = makeDeps({ isTemporary: () => false });

    const result = await runSavePdf(params, deps);

    expect(result).toEqual({ success: true, savedPath: undefined });
    expect(calls.dialogs).toEqual([]);
    expect(calls.saves).toEqual([{ dest: undefined }]);
    expect(calls.approved).toEqual([]);
  });

  it("defaults the Save As dialog to the original dropped name", async () => {
    const { deps, calls } = makeDeps({
      originalNameFor: () => "Holiday Photos.pdf",
    });

    await runSavePdf(params, deps);

    expect(calls.dialogs).toHaveLength(1);
    expect(calls.dialogs[0].defaultPath).toBe(
      path.join("/Users/me/Documents", "Holiday Photos.pdf"),
    );
  });

  it("returns canceled and saves nothing when the dialog is dismissed", async () => {
    const { deps, calls } = makeDeps({
      showSaveDialog: async () => ({ canceled: true }),
    });

    const result = await runSavePdf(params, deps);

    expect(result).toEqual({ success: false, canceled: true });
    expect(calls.saves).toEqual([]);
    expect(calls.approved).toEqual([]);
  });

  it("appends .pdf to an extensionless destination before saving", async () => {
    const { deps, calls } = makeDeps({
      showSaveDialog: async () => ({
        canceled: false,
        filePath: path.join("/Users/me/Documents", "no-extension"),
      }),
    });

    await runSavePdf(params, deps);

    const chosen = path.join("/Users/me/Documents", "no-extension.pdf");
    expect(calls.saves).toEqual([{ dest: chosen }]);
    expect(calls.approved).toEqual([chosen]);
  });

  it("asks the dialog to confirm overwrites (Linux opts in)", async () => {
    const { deps, calls } = makeDeps();
    await runSavePdf(params, deps);
    expect(calls.dialogs[0].properties).toEqual(["showOverwriteConfirmation"]);
  });

  it("asks again when adding .pdf lands on an existing file", async () => {
    const typed = path.join("/Users/me/Documents", "report");
    const withExt = `${typed}.pdf`;
    const answers = [typed, withExt];
    const { deps, calls } = makeDeps({
      fileExists: async (p) => p === withExt,
      showSaveDialog: async (options) => {
        calls.dialogs.push(options);
        return { canceled: false, filePath: answers.shift() };
      },
    });

    await runSavePdf(params, deps);

    expect(calls.dialogs).toHaveLength(2);
    expect(calls.dialogs[1].defaultPath).toBe(withExt);
    expect(calls.saves).toEqual([{ dest: withExt }]);
  });

  it("saves nothing when the second dialog is canceled", async () => {
    const typed = path.join("/Users/me/Documents", "report");
    const answers = [{ canceled: false, filePath: typed }, { canceled: true }];
    const { deps, calls } = makeDeps({
      fileExists: async () => true,
      showSaveDialog: async (options) => {
        calls.dialogs.push(options);
        return answers.shift()!;
      },
    });

    const result = await runSavePdf(params, deps);

    expect(result).toEqual({ success: false, canceled: true });
    expect(calls.dialogs).toHaveLength(2);
    expect(calls.saves).toEqual([]);
  });

  it("approves only a successful save", async () => {
    const { deps, calls } = makeDeps({
      savePdf: async () => ({ success: false, error: "disk full" }),
    });

    const result = await runSavePdf(params, deps);

    expect(result.success).toBe(false);
    expect(calls.approved).toEqual([]);
  });
});
