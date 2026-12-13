import type { PdfInfo } from "../../../shared/types";
import type { LoadedPdf } from "../types/pdf";

// The display name for a PDF path. Handles both separators; a path with no
// file component keeps its last segment.
export function fileNameFromPath(p: string): string {
  return p.replace(/\\/g, "/").split("/").pop() ?? p;
}

interface LoadedPdfInput {
  filePath: string;
  fileName?: string;
  info: PdfInfo;
  temporary: boolean;
}

// Build the store's LoadedPdf from an opened file plus its PDF info.
export function toLoadedPdf({
  filePath,
  fileName,
  info,
  temporary,
}: LoadedPdfInput): LoadedPdf {
  return {
    filePath,
    fileName: fileName ?? fileNameFromPath(filePath),
    totalPages: info.pageCount,
    fileSizeBytes: info.fileSizeBytes,
    isTemporaryCopy: temporary,
  };
}
