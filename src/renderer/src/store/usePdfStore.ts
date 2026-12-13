import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import { enableMapSet } from "immer";
import type { StateCreator } from "zustand";
import {
  createDocumentSlice,
  type DocumentSlice,
  selectHasUnsavedPageEdits,
  selectHasUnsavedWork,
} from "./slices/document";
import { createSessionSlice, type SessionSlice } from "./slices/session";
import { createOutputSlice, type OutputSlice } from "./slices/output";
import { createTourSlice, type TourSlice } from "./slices/tour";

// Immer's Set/Map support is needed for `selectedPageIndices` and the
// output-config override set. Must run before the store is created.
enableMapSet();

export type PdfStore = DocumentSlice & SessionSlice & OutputSlice & TourSlice;

// A slice creator as it appears inside the immer middleware: `set` takes a
// recipe over a Draft of the whole store.
export type PdfStoreSlice<T> = StateCreator<
  PdfStore,
  [["zustand/immer", never]],
  [],
  T
>;

export const usePdfStore = create<PdfStore>()(
  immer((...args) => ({
    ...createDocumentSlice(...args),
    ...createSessionSlice(...args),
    ...createOutputSlice(...args),
    ...createTourSlice(...args),
  })),
);

// Existing imports keep working without reaching into the slices.
export { selectHasUnsavedPageEdits, selectHasUnsavedWork };
