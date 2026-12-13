import type { AppPhase, LoadedPdf } from "../../types/pdf";
import type { PdfStoreSlice } from "../usePdfStore";
import {
  clearDocumentState,
  clearOutputState,
  clearSessionState,
  clearTourState,
} from "../reset";

export interface SessionSlice {
  // Phase
  phase: AppPhase;
  setPhase: (phase: AppPhase) => void;

  // Loaded PDF
  loadedPdf: LoadedPdf | null;
  setLoadedPdf: (pdf: LoadedPdf) => void;
  // After Save As: the document now lives at `filePath` (a real file).
  setLoadedPdfPath: (
    filePath: string,
    fileName: string,
    fileSizeBytes?: number,
  ) => void;

  reloadToken: number; // bumped on successful save so renderers reload the file

  // Processing
  processingProgress: number; // 0-1
  processingCurrent: number;
  processingTotal: number;
  setProcessingProgress: (current: number, total: number) => void;
  outputFilePaths: string[];
  setOutputFilePaths: (paths: string[]) => void;

  // Error
  errorMessage: string;
  setError: (msg: string) => void;

  // Reset: back to a blank workspace, every slice cleared.
  reset: () => void;
}

export const createSessionSlice: PdfStoreSlice<SessionSlice> = (set) => ({
  phase: "drop",
  loadedPdf: null,
  reloadToken: 0,
  processingProgress: 0,
  processingCurrent: 0,
  processingTotal: 0,
  outputFilePaths: [],
  errorMessage: "",

  setPhase: (phase) =>
    set((s) => {
      s.phase = phase;
    }),

  setLoadedPdf: (pdf) =>
    set((s) => {
      // A new document starts from a blank workspace. The helpers build fresh
      // collections; leftovers from a previous file's run are cleared too.
      clearDocumentState(s);
      clearOutputState(s);
      s.loadedPdf = pdf;
      s.pages = Array.from({ length: pdf.totalPages }, (_, i) => ({
        pageId: `page-${i}`,
        originalIndex: i,
        rotation: 0 as const,
      }));
      s.errorMessage = "";
      s.outputFilePaths = [];
      s.processingProgress = 0;
      s.processingCurrent = 0;
      s.processingTotal = 0;
    }),

  setLoadedPdfPath: (filePath, fileName, fileSizeBytes) =>
    set((s) => {
      if (!s.loadedPdf) return;
      s.loadedPdf.filePath = filePath;
      s.loadedPdf.fileName = fileName;
      s.loadedPdf.isTemporaryCopy = false;
      if (typeof fileSizeBytes === "number") {
        s.loadedPdf.fileSizeBytes = fileSizeBytes;
      }
    }),

  setProcessingProgress: (current, total) =>
    set((s) => {
      s.processingCurrent = current;
      s.processingTotal = total;
      s.processingProgress = total > 0 ? current / total : 0;
    }),

  setOutputFilePaths: (paths) =>
    set((s) => {
      s.outputFilePaths = paths;
    }),

  setError: (msg) =>
    set((s) => {
      s.errorMessage = msg;
      s.phase = "error";
    }),

  reset: () =>
    set((s) => {
      clearDocumentState(s);
      clearSessionState(s);
      clearOutputState(s);
      clearTourState(s);
    }),
});
