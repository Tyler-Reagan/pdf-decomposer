import { app, shell } from "electron";
import { promises as fs } from "fs";
import { EncryptedPDFError, PDFDocument } from "pdf-lib";
import {
  realpathOrResolve,
  resolveOutputPath,
  splitPdf,
} from "../utils/pdf-splitter";
import { exists } from "../utils/fs-atomic";
import { savePdf } from "../utils/save-pdf";
import { runSavePdf } from "../utils/save-flow";
import { findExistingOutputs } from "../utils/output-conflicts";
import { originalTempCopyName } from "../utils/temp-files";
import { handleTrusted, sendEvent } from "../security/ipc-guard";
import { pathRegistry } from "../security/path-registry";
import { showOpenDialogFor, showSaveDialogFor } from "./dialogs";
import { IPC } from "../../shared/ipc";
import type {
  OutputTarget,
  SplitPdfParams,
  SavePdfParams,
  SavePdfResult,
  PdfInfo,
} from "../../shared/types";

const ENCRYPTED_MESSAGE =
  "This PDF is password-protected. Remove the password in your PDF reader and try again.";

export function registerPdfHandlers(): void {
  // Open file dialog
  handleTrusted(IPC.openPdfDialog, async (event) => {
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
    IPC.getPdfInfo,
    async (_event, filePath: string): Promise<PdfInfo> => {
      pathRegistry.assertApprovedFile(filePath);
      let pdf: PDFDocument;
      let fileSizeBytes: number;
      try {
        fileSizeBytes = (await fs.stat(filePath)).size;
        pdf = await PDFDocument.load(await fs.readFile(filePath));
      } catch (err) {
        if (err instanceof EncryptedPDFError)
          throw new Error(ENCRYPTED_MESSAGE, { cause: err });
        throw new Error(
          `Failed to read PDF: ${err instanceof Error ? err.message : String(err)}`,
          { cause: err },
        );
      }
      if (pdf.isEncrypted) throw new Error(ENCRYPTED_MESSAGE);
      return { pageCount: pdf.getPageCount(), fileSizeBytes };
    },
  );

  // Read raw PDF bytes (for renderer/worker)
  handleTrusted(IPC.readPdfFile, async (_event, filePath: string) => {
    pathRegistry.assertApprovedFile(filePath);
    try {
      return new Uint8Array(await fs.readFile(filePath));
    } catch (err) {
      throw new Error(
        `Failed to read file: ${err instanceof Error ? err.message : String(err)}`,
        { cause: err },
      );
    }
  });

  // Which of these outputs already exist on disk (to confirm replacing them).
  handleTrusted(IPC.checkOutputConflicts, (_event, targets: OutputTarget[]) =>
    findExistingOutputs(targets, {
      resolveOutputPath,
      realpathOrResolve,
      assertApprovedOutput: (dir, outputPath) =>
        pathRegistry.assertApprovedOutput(dir, outputPath),
      fileExists: exists,
    }),
  );

  // Split PDF
  handleTrusted(IPC.splitPdf, async (event, params: SplitPdfParams) => {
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
      { onProgress: (p) => sendEvent(event.sender, IPC.splitProgress, p) },
    );
  });

  // Save pending rotate/delete edits.
  handleTrusted(
    IPC.savePdf,
    async (event, params: SavePdfParams): Promise<SavePdfResult> => {
      pathRegistry.assertApprovedFile(params.sourcePath);
      return runSavePdf(params, {
        isTemporary: (p) => pathRegistry.isTemporary(p),
        originalNameFor: originalTempCopyName,
        documentsDir: app.getPath("documents"),
        showSaveDialog: (options) => showSaveDialogFor(event, options),
        savePdf,
        approveFile: (p) => pathRegistry.approveFile(p),
        fileExists: exists,
      });
    },
  );

  // Open a folder the user chose in Explorer/Finder. Only approved
  // directories — which also stops this launching .app bundles or files.
  handleTrusted(IPC.openPath, async (_event, pathToOpen: string) => {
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
