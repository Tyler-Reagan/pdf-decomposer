import { selectHasUnsavedWork, usePdfStore } from "../store/usePdfStore";

// Before leaving the current file (Home, Back): true if there's nothing to
// lose or the user agrees to lose it. Reads the store on demand so callers
// don't have to subscribe to groups/pages just for this.
export function confirmDiscardWork(): boolean {
  if (!selectHasUnsavedWork(usePdfStore.getState())) return true;
  return window.confirm(
    "Load a different file? Your unsaved page edits and output groups will be lost.",
  );
}
