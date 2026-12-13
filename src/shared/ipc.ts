// The IPC contract shared by main, preload, and the renderer: one source for
// channel names and their argument/result types. Keep this module type-only
// plus string constants (no Node or Electron imports) so every tsconfig and
// the sandboxed preload bundle can import it.

import type {
  OpenedFile,
  OutputTarget,
  PdfInfo,
  RegisterDroppedFileParams,
  SavePdfParams,
  SavePdfResult,
  SplitPdfParams,
  SplitPdfResult,
  SplitProgressEvent,
} from "./types";

// Channel names. Kebab-case, matching the strings main and preload used
// before the contract existed (they also appear in error text).
export const IPC = {
  openPdfDialog: "open-pdf-dialog",
  getPdfInfo: "get-pdf-info",
  readPdfFile: "read-pdf-file",
  registerDroppedFile: "register-dropped-file",
  chooseSaveDirectory: "choose-save-directory",
  checkOutputConflicts: "check-output-conflicts",
  splitPdf: "split-pdf",
  savePdf: "save-pdf",
  openPath: "open-path",
  getDemoPdfPath: "get-demo-pdf-path",
  getAppVersion: "get-app-version",
  splitProgress: "split-progress",
} as const;

// The invoke channels, in the order the bridge exposes them. The event
// channel is deliberately absent: it goes main → renderer, not invoke.
export const INVOKE_CHANNELS = [
  IPC.openPdfDialog,
  IPC.getPdfInfo,
  IPC.readPdfFile,
  IPC.registerDroppedFile,
  IPC.chooseSaveDirectory,
  IPC.checkOutputConflicts,
  IPC.splitPdf,
  IPC.savePdf,
  IPC.openPath,
  IPC.getDemoPdfPath,
  IPC.getAppVersion,
] as const;

export type IpcChannel = (typeof INVOKE_CHANNELS)[number];

// One row per invoke channel: the listener's extra arguments as a tuple and
// the value the invoke resolves to.
export interface IpcInvokeMap {
  "open-pdf-dialog": { args: []; result: string | null };
  "get-pdf-info": { args: [filePath: string]; result: PdfInfo };
  "read-pdf-file": { args: [filePath: string]; result: Uint8Array };
  "register-dropped-file": {
    args: [params: RegisterDroppedFileParams];
    result: OpenedFile;
  };
  "choose-save-directory": {
    args: [defaultPath?: string];
    result: string | null;
  };
  "check-output-conflicts": {
    args: [targets: OutputTarget[]];
    result: string[];
  };
  "split-pdf": { args: [params: SplitPdfParams]; result: SplitPdfResult };
  "save-pdf": { args: [params: SavePdfParams]; result: SavePdfResult };
  "open-path": { args: [pathToOpen: string]; result: void };
  "get-demo-pdf-path": { args: []; result: string };
  "get-app-version": { args: []; result: string };
}

// Push events sent from main to the renderer.
export interface IpcEventMap {
  "split-progress": SplitProgressEvent;
}

// The bridge the preload exposes on `window.electronAPI`. Method names stay
// camelCase; every request is typed from `IpcInvokeMap`.
export interface RendererApi {
  platform: NodeJS.Platform;
  openPdfDialog(): Promise<IpcInvokeMap["open-pdf-dialog"]["result"]>;
  getPdfInfo(filePath: string): Promise<IpcInvokeMap["get-pdf-info"]["result"]>;
  readPdfFile(
    filePath: string,
  ): Promise<IpcInvokeMap["read-pdf-file"]["result"]>;
  openDroppedFile(
    file: File,
  ): Promise<IpcInvokeMap["register-dropped-file"]["result"]>;
  chooseSaveDirectory(
    defaultPath?: string,
  ): Promise<IpcInvokeMap["choose-save-directory"]["result"]>;
  // Paths among `targets` that already exist on disk.
  checkOutputConflicts(
    targets: OutputTarget[],
  ): Promise<IpcInvokeMap["check-output-conflicts"]["result"]>;
  splitPdf(
    params: SplitPdfParams,
  ): Promise<IpcInvokeMap["split-pdf"]["result"]>;
  savePdf(params: SavePdfParams): Promise<IpcInvokeMap["save-pdf"]["result"]>;
  openPath(pathToOpen: string): Promise<IpcInvokeMap["open-path"]["result"]>;
  onSplitProgress(
    callback: (event: IpcEventMap["split-progress"]) => void,
  ): () => void;
  getDemoPdfPath(): Promise<IpcInvokeMap["get-demo-pdf-path"]["result"]>;
  getAppVersion(): Promise<IpcInvokeMap["get-app-version"]["result"]>;
}
