import type {
  AppPhase,
  HistorySnapshot,
  LoadedPdf,
  MetaGroup,
  MetaGroupDirConfig,
  OutputFile,
  PageGroup,
  PageState,
} from "../types/pdf";

// Reset helpers build fresh values (never a shared module-level array or
// object) so a reset store can't alias state from the previous session.

interface DocumentResetFields {
  pages: PageState[];
  groups: PageGroup[];
  metaGroups: MetaGroup[];
  selectedPageIndices: Set<number>;
  undoStack: HistorySnapshot[];
  redoStack: HistorySnapshot[];
  historyCoalesce: { key: string; at: number } | null;
}

export function clearDocumentState(s: DocumentResetFields): void {
  s.pages = [];
  s.groups = [];
  s.metaGroups = [];
  s.selectedPageIndices = new Set<number>();
  s.undoStack = [];
  s.redoStack = [];
  s.historyCoalesce = null;
}

interface SessionResetFields {
  phase: AppPhase;
  loadedPdf: LoadedPdf | null;
  reloadToken: number;
  processingProgress: number;
  processingCurrent: number;
  processingTotal: number;
  outputFilePaths: string[];
  errorMessage: string;
}

export function clearSessionState(s: SessionResetFields): void {
  s.phase = "drop";
  s.loadedPdf = null;
  s.reloadToken = 0;
  s.processingProgress = 0;
  s.processingCurrent = 0;
  s.processingTotal = 0;
  s.outputFilePaths = [];
  s.errorMessage = "";
}

interface OutputResetFields {
  outputFiles: OutputFile[];
  saveDirectory: string;
  outputDirs: Record<string, string>;
  applyDirToAll: boolean;
  dirOverrides: Set<string>;
  metaGroupDirs: Record<string, MetaGroupDirConfig>;
}

export function clearOutputState(s: OutputResetFields): void {
  s.outputFiles = [];
  s.saveDirectory = "";
  s.outputDirs = {};
  s.applyDirToAll = false;
  s.dirOverrides = new Set<string>();
  s.metaGroupDirs = {};
}

interface TourResetFields {
  tourActive: boolean;
  tourStepIndex: number;
}

export function clearTourState(s: TourResetFields): void {
  s.tourActive = false;
  s.tourStepIndex = 0;
}
