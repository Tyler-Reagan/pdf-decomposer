import { contextBridge, ipcRenderer, webUtils } from "electron";
import type {
  SplitPdfParams,
  SplitPdfResult,
  SplitProgressEvent,
  SavePdfParams,
  SavePdfResult,
  OpenedFile,
  OutputTarget,
} from "../shared/types";

const api = {
  platform: process.platform,

  openPdfDialog: (): Promise<string | null> =>
    ipcRenderer.invoke("open-pdf-dialog"),

  getPdfInfo: (
    filePath: string,
  ): Promise<{ pageCount: number; fileSizeBytes: number }> =>
    ipcRenderer.invoke("get-pdf-info", filePath),

  readPdfFile: (filePath: string): Promise<Uint8Array> =>
    ipcRenderer.invoke("read-pdf-file", filePath),

  // Resolves a dropped File to something main can open. The OS path comes
  // from webUtils here (the renderer never hands main a raw path for drops),
  // and the bytes are read immediately: files dragged from a browser or
  // email client live in a temp dir that can disappear right after the drop.
  openDroppedFile: async (file: File): Promise<OpenedFile> => {
    const path = webUtils.getPathForFile(file);
    const bytes = new Uint8Array(await file.arrayBuffer());
    return ipcRenderer.invoke("register-dropped-file", {
      path,
      bytes,
      name: file.name,
    });
  },

  chooseSaveDirectory: (defaultPath?: string): Promise<string | null> =>
    ipcRenderer.invoke("choose-save-directory", defaultPath),

  checkOutputConflicts: (targets: OutputTarget[]): Promise<string[]> =>
    ipcRenderer.invoke("check-output-conflicts", targets),

  splitPdf: (params: SplitPdfParams): Promise<SplitPdfResult> =>
    ipcRenderer.invoke("split-pdf", params),

  savePdf: (params: SavePdfParams): Promise<SavePdfResult> =>
    ipcRenderer.invoke("save-pdf", params),

  openPath: (pathToOpen: string): Promise<void> =>
    ipcRenderer.invoke("open-path", pathToOpen),

  onSplitProgress: (
    callback: (event: SplitProgressEvent) => void,
  ): (() => void) => {
    const handler = (
      _: Electron.IpcRendererEvent,
      data: SplitProgressEvent,
    ): void => callback(data);
    ipcRenderer.on("split-progress", handler);
    return () => ipcRenderer.removeListener("split-progress", handler);
  },

  getDemoPdfPath: (): Promise<string> =>
    ipcRenderer.invoke("get-demo-pdf-path"),

  getAppVersion: (): Promise<string> => ipcRenderer.invoke("get-app-version"),
};

// contextIsolation is always enabled (see the main-process webPreferences), so
// the bridge is the only exposure path — no non-isolated window.* fallback.
try {
  contextBridge.exposeInMainWorld("electronAPI", api);
} catch (error) {
  console.error(error);
}
