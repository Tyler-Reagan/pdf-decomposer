import type { OutputFile } from "../../types/pdf";
import type { PdfStoreSlice } from "../usePdfStore";

export interface OutputSlice {
  outputFiles: OutputFile[];
  setOutputFiles: (files: OutputFile[]) => void;
  updateOutputFile: (
    groupId: string,
    updates: Partial<Omit<OutputFile, "groupId">>,
  ) => void;
  saveDirectory: string;
  setSaveDirectory: (dir: string) => void;
}

export const createOutputSlice: PdfStoreSlice<OutputSlice> = (set) => ({
  outputFiles: [],
  saveDirectory: "",

  setOutputFiles: (files) =>
    set((s) => {
      s.outputFiles = files;
    }),

  updateOutputFile: (groupId, updates) =>
    set((s) => {
      const f = s.outputFiles.find((f) => f.groupId === groupId);
      if (f) Object.assign(f, updates);
    }),

  setSaveDirectory: (dir) =>
    set((s) => {
      s.saveDirectory = dir;
    }),
});
