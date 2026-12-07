import type {
  SplitPdfParams,
  SplitPdfResult,
  SplitProgressEvent,
  SavePdfParams,
  SavePdfResult,
  PdfInfo,
  OpenedFile,
  OutputTarget,
} from "../shared/types";

export interface ElectronAppAPI {
  platform: NodeJS.Platform;
  openPdfDialog(): Promise<string | null>;
  getPdfInfo(filePath: string): Promise<PdfInfo>;
  readPdfFile(filePath: string): Promise<Uint8Array>;
  openDroppedFile(file: File): Promise<OpenedFile>;
  chooseSaveDirectory(defaultPath?: string): Promise<string | null>;
  // Paths among `targets` that already exist on disk.
  checkOutputConflicts(targets: OutputTarget[]): Promise<string[]>;
  splitPdf(params: SplitPdfParams): Promise<SplitPdfResult>;
  savePdf(params: SavePdfParams): Promise<SavePdfResult>;
  openPath(pathToOpen: string): Promise<void>;
  onSplitProgress(callback: (event: SplitProgressEvent) => void): () => void;
  getDemoPdfPath(): Promise<string>;
  getAppVersion(): Promise<string>;
}

declare global {
  interface Window {
    electronAPI: ElectronAppAPI;
  }
}
