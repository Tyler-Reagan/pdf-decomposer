import { useEffect, useId, useRef } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "../../components/Button";

interface ReplaceFilesModalProps {
  existingPaths: string[];
  onCancel: () => void;
  onConfirm: () => void;
}

function fileName(p: string): string {
  return p.replace(/\\/g, "/").split("/").pop() ?? p;
}

// Confirms replacing output files that already exist on disk. Cancel is the
// default (focused on open, and what Escape does).
export function ReplaceFilesModal({
  existingPaths,
  onCancel,
  onConfirm,
}: ReplaceFilesModalProps) {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const count = existingPaths.length;

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="bg-surf-2 border border-bdr-hi rounded-xl shadow-2xl w-[28rem] p-5"
      >
        <div className="flex items-start gap-3 mb-3">
          <div className="w-9 h-9 rounded-full bg-red-500/15 flex items-center justify-center flex-shrink-0">
            <AlertTriangle size={16} strokeWidth={2} className="text-red-500" />
          </div>
          <div className="min-w-0">
            <h3 id={titleId} className="text-ink-1 font-semibold text-sm">
              Replace {count} existing file{count === 1 ? "" : "s"}?
            </h3>
            <p className="text-ink-3 text-xs mt-1">
              {count === 1
                ? "This file already exists"
                : "These files already exist"}{" "}
              and will be overwritten:
            </p>
            <ul className="mt-2 max-h-40 overflow-y-auto space-y-0.5">
              {existingPaths.map((p) => (
                <li
                  key={p}
                  className="text-ink-2 text-xs font-mono truncate"
                  title={p}
                >
                  {fileName(p)}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button
            ref={cancelRef}
            variant="secondary"
            size="sm"
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button variant="danger" size="sm" onClick={onConfirm}>
            Replace
          </Button>
        </div>
      </div>
    </div>
  );
}
