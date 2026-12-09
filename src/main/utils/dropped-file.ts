// A drop is the user's own file (load and save in place) when it's a real PDF
// outside the OS temp dirs; anything else gets a private copy and Save As.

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
