import { RotateCcw, RotateCw, Trash2, Save } from "lucide-react";
import { Button } from "../../components/Button";

interface PageEditToolbarProps {
  hasSelection: boolean;
  canDeleteSelection: boolean;
  canUndo: boolean;
  canRedo: boolean;
  dirty: boolean;
  saving: boolean;
  savedFlash: boolean;
  saveAs: boolean; // temp copy: saving opens a Save As dialog
  onRotateSelection: (direction: "cw" | "ccw") => void;
  onDeleteSelection: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onSaveClick: () => void;
}

export function PageEditToolbar({
  hasSelection,
  canDeleteSelection,
  canUndo,
  canRedo,
  dirty,
  saving,
  savedFlash,
  saveAs,
  onRotateSelection,
  onDeleteSelection,
  onUndo,
  onRedo,
  onSaveClick,
}: PageEditToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Page editing"
      className="px-2.5 py-1.5 border-b border-bdr flex-shrink-0 flex items-center gap-1 bg-surf-3/40"
    >
      <button
        disabled={saving || !hasSelection}
        onClick={() => onRotateSelection("ccw")}
        title="Rotate selection left"
        aria-label="Rotate selection left"
        className="w-7 h-7 rounded-md hover:bg-ctrl disabled:opacity-30 flex items-center justify-center text-ink-2 cursor-pointer disabled:cursor-not-allowed"
      >
        <RotateCcw size={13} strokeWidth={2} />
      </button>
      <button
        disabled={saving || !hasSelection}
        onClick={() => onRotateSelection("cw")}
        title="Rotate selection right"
        aria-label="Rotate selection right"
        className="w-7 h-7 rounded-md hover:bg-ctrl disabled:opacity-30 flex items-center justify-center text-ink-2 cursor-pointer disabled:cursor-not-allowed"
      >
        <RotateCw size={13} strokeWidth={2} />
      </button>
      <button
        disabled={saving || !hasSelection || !canDeleteSelection}
        onClick={onDeleteSelection}
        title="Delete selection"
        aria-label="Delete selection"
        className="w-7 h-7 rounded-md hover:bg-ctrl disabled:opacity-30 flex items-center justify-center text-danger cursor-pointer disabled:cursor-not-allowed"
      >
        <Trash2 size={13} strokeWidth={2} />
      </button>

      <div className="w-px h-4 bg-bdr mx-1" />

      <button
        onClick={onUndo}
        disabled={saving || !canUndo}
        className="text-ink-3 hover:text-ink-1 disabled:opacity-30 text-[11px] px-2 cursor-pointer disabled:cursor-not-allowed"
      >
        Undo
      </button>
      <button
        onClick={onRedo}
        disabled={saving || !canRedo}
        className="text-ink-3 hover:text-ink-1 disabled:opacity-30 text-[11px] px-2 cursor-pointer disabled:cursor-not-allowed"
      >
        Redo
      </button>

      <Button
        size="sm"
        variant={dirty ? "primary" : "secondary"}
        disabled={!dirty || saving}
        onClick={onSaveClick}
      >
        <Save size={12} strokeWidth={2} />
        {saving
          ? "Saving…"
          : savedFlash
            ? "Saved"
            : saveAs
              ? "Save As…"
              : "Save"}
      </Button>
    </div>
  );
}
