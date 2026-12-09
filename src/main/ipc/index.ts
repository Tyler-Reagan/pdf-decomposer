import { registerPdfHandlers } from "./pdf-handlers";
import { registerFsHandlers } from "./fs-handlers";
import { registerDroppedFileHandlers } from "./dropped-file-handlers";

export function registerIpcHandlers(): void {
  registerPdfHandlers();
  registerFsHandlers();
  registerDroppedFileHandlers();
}
