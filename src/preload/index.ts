import { contextBridge, ipcRenderer, webUtils } from "electron";
import {
  IPC,
  type IpcChannel,
  type IpcEventMap,
  type IpcInvokeMap,
  type RendererApi,
} from "../shared/ipc";
import type { OpenedFile } from "../shared/types";

// Derived from the event map without repeating the channel literal.
type SplitProgressPayload = IpcEventMap[typeof IPC.splitProgress];

// Every invoke goes through this one typed wrapper, so a channel that isn't
// in the contract (or arguments of the wrong shape) fails to compile.
function invoke<K extends IpcChannel>(
  channel: K,
  ...args: IpcInvokeMap[K]["args"]
): Promise<IpcInvokeMap[K]["result"]> {
  return ipcRenderer.invoke(channel, ...args);
}

const api: RendererApi = {
  platform: process.platform,

  openPdfDialog: () => invoke(IPC.openPdfDialog),

  getPdfInfo: (filePath) => invoke(IPC.getPdfInfo, filePath),

  readPdfFile: (filePath) => invoke(IPC.readPdfFile, filePath),

  // Bytes are read immediately: files dragged from a browser or email client
  // live in a temp dir that can disappear right after the drop.
  openDroppedFile: async (file: File): Promise<OpenedFile> => {
    const path = webUtils.getPathForFile(file);
    const bytes = new Uint8Array(await file.arrayBuffer());
    return invoke(IPC.registerDroppedFile, { path, bytes, name: file.name });
  },

  chooseSaveDirectory: (defaultPath) =>
    invoke(IPC.chooseSaveDirectory, defaultPath),

  checkOutputConflicts: (targets) => invoke(IPC.checkOutputConflicts, targets),

  splitPdf: (params) => invoke(IPC.splitPdf, params),

  savePdf: (params) => invoke(IPC.savePdf, params),

  openPath: (pathToOpen) => invoke(IPC.openPath, pathToOpen),

  onSplitProgress: (
    callback: (event: SplitProgressPayload) => void,
  ): (() => void) => {
    const channel = IPC.splitProgress;
    const handler = (
      _: Electron.IpcRendererEvent,
      data: SplitProgressPayload,
    ): void => callback(data);
    ipcRenderer.on(channel, handler);
    return () => ipcRenderer.removeListener(channel, handler);
  },

  getDemoPdfPath: () => invoke(IPC.getDemoPdfPath),

  getAppVersion: () => invoke(IPC.getAppVersion),
};

// contextIsolation is always enabled (see the main-process webPreferences), so
// the bridge is the only exposure path — no non-isolated window.* fallback.
try {
  contextBridge.exposeInMainWorld("electronAPI", api);
} catch (error) {
  console.error(error);
}
