import { app, shell } from "electron";
import { promises as fs } from "fs";
import { EncryptedPDFError, PDFDocument } from "pdf-lib";
import { resolveOutputPath, splitPdf } from "../utils/pdf-splitter";
import { savePdf } from "../utils/save-pdf";
import { runSavePdf } from "../utils/save-flow";
import { findExistingOutputs } from "../utils/output-conflicts";
import { originalTempCopyName } from "../utils/temp-files";
import { handleTrusted } from "../security/ipc-guard";
import { pathRegistry } from "../security/path-registry";
import { showOpenDialogFor, showSaveDialogFor } from "./dialogs";
import type {
  SplitPdfParams,
  SavePdfParams,
  SavePdfResult,
  PdfInfo,
} from "../../shared/types";

const ENCRYPTED_MESSAGE =
  "This PDF is password-protected. Remove the password in your PDF reader and try again.";

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.lstat(p);
    return true;
  } catch {
    return false;
  }
}

export function registerPdfHandlers(): void {
  // Open file dialog
  handleTrusted("open-pdf-dialog", async (event) => {
    const result = await showOpenDialogFor(event, {
      title: "Open PDF",
      filters: [{ name: "PDF Files", extensions: ["pdf"] }],
      properties: ["openFile"],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    const filePath = result.filePaths[0];
    pathRegistry.approveFile(filePath);
    return filePath;
  });

  // Get PDF info (page count, file size). Encrypted PDFs are rejected here:
  // pdf-lib can't reliably write them back out.
  handleTrusted(
    "get-pdf-info",
    async (_event, filePath: string): Promise<PdfInfo> => {
      pathRegistry.assertApprovedFile(filePath);
      let pdf: PDFDocument;
      let fileSizeBytes: number;
      try {
        fileSizeBytes = (await fs.stat(filePath)).size;
        pdf = await PDFDocument.load(await fs.readFile(filePath));
      } catch (err) {
        if (err instanceof EncryptedPDFError)
          throw new Error(ENCRYPTED_MESSAGE);
        throw new Error(
          `Failed to read PDF: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      if (pdf.isEncrypted) throw new Error(ENCRYPTED_MESSAGE);
      return { pageCount: pdf.getPageCount(), fileSizeBytes };
    },
  );

  // Read raw PDF bytes (for renderer/worker)
  handleTrusted("read-pdf-file", async (_event, filePath: string) => {
    pathRegistry.assertApprovedFile(filePath);
    try {
      return new Uint8Array(await fs.readFile(filePath));
    } catch (err) {
      throw new Error(
        `Failed to read file: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  });

  // Which of these outputs already exist on disk (to confirm replacing them).
  handleTrusted("check-output-conflicts", (_event, targets) =>
    findExistingOutputs(targets, {
      resolveOutputPath,
      assertApprovedOutput: (dir, outputPath) =>
        pathRegistry.assertApprovedOutput(dir, outputPath),
      fileExists,
    }),
  );

  // Split PDF
  handleTrusted("split-pdf", async (event, params: SplitPdfParams) => {
    pathRegistry.assertApprovedFile(params.sourcePath);
    if (!Array.isArray(params.groups)) throw new Error("Invalid outputs");
    for (const g of params.groups) {
      pathRegistry.assertApprovedOutput(
        g.outputDir,
        resolveOutputPath(g.outputDir, g.baseName),
      );
    }
    return splitPdf(
      {
        sourcePath: params.sourcePath,
        groups: params.groups,
        overwrite: params.overwrite === true,
      },
      { onProgress: (p) => event.sender.send("split-progress", p) },
    );
  });

  // Save pending rotate/delete edits. In place for the user's own file; for a
  // private temp copy (dropped from a browser/email) ask where to save, so
  // edits never silently land in a temp dir.
  handleTrusted(
    "save-pdf",
    async (event, params: SavePdfParams): Promise<SavePdfResult> => {
      pathRegistry.assertApprovedFile(params.sourcePath);
      return runSavePdf(params, {
        isTemporary: (p) => pathRegistry.isTemporary(p),
        originalNameFor: originalTempCopyName,
        documentsDir: app.getPath("documents"),
        showSaveDialog: (options) => showSaveDialogFor(event, options),
        savePdf,
        approveFile: (p) => pathRegistry.approveFile(p),
      });
    },
  );

  // Open a folder the user chose in Explorer/Finder. Only approved
  // directories — which also stops this launching .app bundles or files.
  handleTrusted("open-path", async (_event, pathToOpen: string) => {
    if (!pathRegistry.isApprovedDir(pathToOpen)) {
      throw new Error("Opening this location was not granted");
    }
    const stat = await fs.stat(pathToOpen).catch(() => {
      throw new Error("Path does not exist");
    });
    if (!stat.isDirectory()) {
      throw new Error("Path is not a directory");
    }
    await shell.openPath(pathToOpen);
  });
}
