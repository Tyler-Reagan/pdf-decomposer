import type { PdfStoreSlice } from "../usePdfStore";

export interface TourSlice {
  tourActive: boolean;
  setTourActive: (active: boolean) => void;
  tourStepIndex: number;
  setTourStepIndex: (index: number) => void;
}

export const createTourSlice: PdfStoreSlice<TourSlice> = (set) => ({
  tourActive: false,
  tourStepIndex: 0,

  setTourActive: (active) =>
    set((s) => {
      s.tourActive = active;
    }),

  setTourStepIndex: (index) =>
    set((s) => {
      s.tourStepIndex = index;
    }),
});
