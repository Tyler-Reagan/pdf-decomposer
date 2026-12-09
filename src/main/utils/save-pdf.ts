import { PDFDocument, degrees } from "pdf-lib";
import { promises as fs } from "fs";
import type { SavePdfParams, SavePdfResult } from "../../shared/types";
import { assertSafePdfPath, writeFileAtomic } from "./fs-atomic";

const ROTATION_DELTAS = new Set([0, 90, 180, 270]);

function isFileBusyError(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException)?.code;
  return code === "EBUSY" || code === "EPERM" || code === "EACCES";
}

function assertValidPages(pages: unknown, pageCount: number): void {
  if (!Array.isArray(pages) || pages.length === 0) {
    throw new Error("Nothing to save: the PDF must keep at least one page");
  }
  for (const p of pages) {
    const { originalIndex, rotationDelta } = (p ?? {}) as Record<
      string,
      unknown
    >;
    if (
      !Number.isInteger(originalIndex) ||
      (originalIndex as number) < 0 ||
      (originalIndex as number) >= pageCount
    ) {
      throw new Error("Invalid page index");
    }
    if (!ROTATION_DELTAS.has(rotationDelta as number)) {
      throw new Error("Invalid page rotation");
    }
  }
}

// Writes the source PDF's pages, reordered/rotated per `params.pages`, to
// `destPath` (the source itself by default, i.e. save in place). Atomic.
export async function savePdf(
  params: SavePdfParams,
  destPath: string = params.sourcePath,
): Promise<SavePdfResult> {
  const { sourcePath, pages } = params;

  try {
    assertSafePdfPath(sourcePath, "source path");
    assertSafePdfPath(destPath, "destination path");

    const sourceBytes = await fs.readFile(sourcePath);
    const sourcePdf = await PDFDocument.load(sourceBytes);
    assertValidPages(pages, sourcePdf.getPageCount());

    const outPdf = await PDFDocument.create();
    const copied = await outPdf.copyPages(
      sourcePdf,
      pages.map((p) => p.originalIndex),
    );
    copied.forEach((page, i) => {
      const spec = pages[i];
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + spec.rotationDelta) % 360));
      outPdf.addPage(page);
    });

    // Update a symlink's target rather than replacing the link itself.
    const writePath = await fs.realpath(destPath).catch(() => destPath);
    await writeFileAtomic(writePath, await outPdf.save());

    const savedSizeBytes = (await fs.stat(writePath)).size;
    return { success: true, savedPath: destPath, savedSizeBytes };
  } catch (err) {
    if (isFileBusyError(err)) {
      return {
        success: false,
        error:
          "Couldn't save — the file may be open in another program. Close it and try again.",
      };
    }
    const error = err instanceof Error ? err.message : String(err);
    return { success: false, error };
  }
}
