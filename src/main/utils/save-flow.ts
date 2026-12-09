import * as path from "path";
import type { SavePdfParams, SavePdfResult } from "../../shared/types";

// In place for the user's own file; Save As for a private temp copy, so
// edits never silently land in a temp dir.

export interface SaveDialogRequest {
  title: string;
  defaultPath: string;
  filters: { name: string; extensions: string[] }[];
  properties: "showOverwriteConfirmation"[];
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
  fileExists(filePath: string): Promise<boolean>;
}

// The Save As dialog can hand back a path with no (or a non-PDF) extension.
export function withPdfExtension(filePath: string): string {
  return path.extname(filePath).toLowerCase() === ".pdf"
    ? filePath
    : `${filePath}.pdf`;
}

// Drop any directory part so a display name can never choose the
// destination folder.
export function saveAsDefaultName(
  originalName: string | undefined,
  sourcePath: string,
): string {
  const base =
    (originalName ?? "").replace(/\\/g, "/").split("/").pop()?.trim() ?? "";
  return withPdfExtension(base !== "" ? base : path.basename(sourcePath));
}

export async function runSavePdf(
  params: SavePdfParams,
  deps: SaveFlowDeps,
): Promise<SavePdfResult> {
  if (!deps.isTemporary(params.sourcePath)) {
    return deps.savePdf(params);
  }

  let defaultPath = path.join(
    deps.documentsDir,
    saveAsDefaultName(
      deps.originalNameFor(params.sourcePath),
      params.sourcePath,
    ),
  );
  for (;;) {
    const result = await deps.showSaveDialog({
      title: "Save PDF As",
      defaultPath,
      filters: [{ name: "PDF Files", extensions: ["pdf"] }],
      // Linux only asks before replacing a file when told to.
      properties: ["showOverwriteConfirmation"],
    });
    if (result.canceled || !result.filePath) {
      return { success: false, canceled: true };
    }

    const chosenPath = withPdfExtension(result.filePath);
    // The dialog's overwrite check saw the name without ".pdf"; ask again
    // with the real name so it can confirm replacing that file.
    if (chosenPath !== result.filePath && (await deps.fileExists(chosenPath))) {
      defaultPath = chosenPath;
      continue;
    }

    const saved = await deps.savePdf(params, chosenPath);
    if (saved.success) deps.approveFile(chosenPath);
    return saved;
  }
}
