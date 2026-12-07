import { app, shell } from "electron";
import { promises as fs } from "fs";
import * as path from "path";
import { PDFDocument } from "pdf-lib";
import { splitPdf } from "../utils/pdf-splitter";
import { savePdf } from "../utils/save-pdf";
import { handleTrusted } from "../security/ipc-guard";
import { pathRegistry } from "../security/path-registry";
import { showOpenDialogFor } from "./dialogs";
import type {
  SplitPdfParams,
  SavePdfParams,
  RegisterDroppedFileParams,
  OpenedFile,
} from "../../shared/types";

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

  // Get PDF info (page count, file size)
  handleTrusted("get-pdf-info", async (_event, filePath: string) => {
    pathRegistry.assertApprovedFile(filePath);
    try {
      const bytes = await fs.readFile(filePath);
      const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
      return {
        pageCount: pdf.getPageCount(),
        fileSizeBytes: bytes.length,
      };
    } catch (err) {
      throw new Error(
        `Failed to read PDF: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  });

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

  // Store drag-dropped PDF bytes to a stable temp path and return it.
  // Needed because files dragged from browsers/email clients live in an OS
  // temp dir that gets deleted almost immediately after the drop event.
  handleTrusted(
    "register-dropped-file",
    async (_event, params: RegisterDroppedFileParams): Promise<OpenedFile> => {
      const dir = path.join(app.getPath("temp"), "pdf-decomposer");
      await fs.mkdir(dir, { recursive: true });
      // Strip directory components and disallowed characters from the filename.
      const safeName = path
        .basename(String(params.name))
        .replace(/[/\\<>:"|?*\0]/g, "_");
      const dest = path.join(dir, safeName);
      await fs.writeFile(dest, params.bytes);
      pathRegistry.approveFile(dest);
      pathRegistry.markTemporary(dest);
      return { filePath: dest, fileName: safeName, temporary: true };
    },
  );

  // Split PDF
  handleTrusted("split-pdf", async (_event, params: SplitPdfParams) => {
    pathRegistry.assertApprovedFile(params.sourcePath);
    for (const g of params.groups) {
      pathRegistry.assertApprovedOutput(
        path.dirname(g.outputPath),
        g.outputPath,
      );
    }
    return splitPdf(params);
  });

  // Save pending rotate/delete edits back to the source file
  handleTrusted("save-pdf", async (_event, params: SavePdfParams) => {
    pathRegistry.assertApprovedFile(params.sourcePath);
    return savePdf(params);
  });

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
