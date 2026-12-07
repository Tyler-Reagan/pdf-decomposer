import * as path from "path";
import type { SavePdfParams, SavePdfResult } from "../../shared/types";

// The save flow's decisions, separated from Electron so they can be tested
// directly: in-place for the user's own file, Save As for a private temp copy.
// `pdf-handlers.ts` supplies the dialog, registry and save function.

export interface SaveDialogRequest {
  title: string;
  defaultPath: string;
  filters: { name: string; extensions: string[] }[];
}

export interface SaveFlowDeps {
  isTemporary(sourcePath: string): boolean;
  originalNameFor(sourcePath: string): string | undefined;
  documentsDir: string;
  showSaveDialog(
    options: SaveDialogRequest,
  ): Promise<{ canceled: boolean; filePath?: string }>;
  savePdf(params: SavePdfParams, destPath?: string): Promise<SavePdfResult>;
  approveFile(filePath: string): void;
}

// The Save As dialog can hand back a path with no extension (or a non-PDF
// one); the user chose "Save PDF As", so make the result a .pdf file.
export function withPdfExtension(filePath: string): string {
  return path.extname(filePath).toLowerCase() === ".pdf"
    ? filePath
    : `${filePath}.pdf`;
}

// Default file name in the Save As dialog: the name of the file the user
// dropped, not the sanitized temp copy's basename. Drop any directory part so
// a display name can never choose the destination folder.
export function saveAsDefaultName(
  originalName: string | undefined,
  sourcePath: string,
): string {
  const raw = typeof originalName === "string" ? originalName : "";
  const base = raw.replace(/\\/g, "/").split("/").pop()?.trim() ?? "";
  return withPdfExtension(base !== "" ? base : path.basename(sourcePath));
}

export async function runSavePdf(
  params: SavePdfParams,
  deps: SaveFlowDeps,
): Promise<SavePdfResult> {
  if (!deps.isTemporary(params.sourcePath)) {
    return deps.savePdf(params);
  }

  const result = await deps.showSaveDialog({
    title: "Save PDF As",
    defaultPath: path.join(
      deps.documentsDir,
      saveAsDefaultName(
        deps.originalNameFor(params.sourcePath),
        params.sourcePath,
      ),
    ),
    filters: [{ name: "PDF Files", extensions: ["pdf"] }],
  });
  if (result.canceled || !result.filePath) {
    return { success: false, canceled: true };
  }

  const chosenPath = withPdfExtension(result.filePath);
  const saved = await deps.savePdf(params, chosenPath);
  if (saved.success) deps.approveFile(chosenPath);
  return saved;
}
