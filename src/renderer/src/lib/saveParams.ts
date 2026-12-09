import type { SavePdfParams } from "../../../shared/types";
import type { PageState } from "../types/pdf";

// The save IPC call's page list: original position on disk plus the pending
// rotation delta. `pages` order is the final order.
export function toSavePdfParams(
  sourcePath: string,
  pages: readonly PageState[],
): SavePdfParams {
  return {
    sourcePath,
    pages: pages.map((p) => ({
      originalIndex: p.originalIndex,
      rotationDelta: p.rotation,
    })),
  };
}
