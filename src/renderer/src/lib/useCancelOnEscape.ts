import { useEffect, useRef } from "react";

// For confirm dialogs where Cancel is the safe default: focuses the returned
// ref on mount and calls `onCancel` on Escape.
export function useCancelOnEscape(onCancel: () => void) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return cancelRef;
}
