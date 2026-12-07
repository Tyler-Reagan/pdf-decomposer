// Whether a drag-dropped file is the user's own file (load and save in place)
// or a copy that must live in app temp storage (Save becomes Save As). Pure
// decision logic with injected checks, so it can be tested without Electron.

interface DroppedFileDeps {
  isRealPdfFile(p: string): Promise<boolean>;
  isUnderTempRoot(p: string): boolean;
}

export async function shouldOpenDroppedFileInPlace(
  droppedPath: unknown,
  deps: DroppedFileDeps,
): Promise<boolean> {
  if (typeof droppedPath !== "string" || droppedPath.length === 0) {
    return false;
  }
  if (!(await deps.isRealPdfFile(droppedPath))) return false;
  return !deps.isUnderTempRoot(droppedPath);
}
