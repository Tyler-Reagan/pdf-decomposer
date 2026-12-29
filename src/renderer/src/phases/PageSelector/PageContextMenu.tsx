import { useCallback, useEffect, useRef } from "react";
import { RotateCcw, RotateCw, Trash2 } from "lucide-react";

interface PageContextMenuProps {
  x: number;
  y: number;
  canDelete: boolean;
  onRotate: (direction: "cw" | "ccw") => void;
  onDelete: () => void;
  onClose: () => void;
}

const ITEMS_SELECTOR = 'button[role="menuitem"]:not(:disabled)';

export function PageContextMenu({
  x,
  y,
  canDelete,
  onRotate,
  onDelete,
  onClose,
}: PageContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const close = useCallback(() => {
    onClose();
    previousFocusRef.current?.focus();
  }, [onClose]);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    menuRef.current?.querySelector<HTMLButtonElement>(ITEMS_SELECTOR)?.focus();
    const onDown = (e: MouseEvent): void => {
      if (!menuRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [close]);

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const items = [
      ...(menuRef.current?.querySelectorAll<HTMLButtonElement>(
        ITEMS_SELECTOR,
      ) ?? []),
    ];
    if (items.length === 0) return;
    e.preventDefault();
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    let next = 0;
    if (e.key === "ArrowDown") next = (current + 1) % items.length;
    else if (e.key === "ArrowUp")
      next = current <= 0 ? items.length - 1 : current - 1;
    else if (e.key === "End") next = items.length - 1;
    items[next].focus();
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Page actions"
      onKeyDown={onKeyDown}
      className="fixed z-50 bg-surf-2 border border-bdr-hi rounded-lg shadow-2xl py-1 w-40"
      style={{ left: x, top: y }}
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onRotate("ccw");
          close();
        }}
        className="w-full text-left px-3 py-1.5 text-xs text-ink-2 hover:bg-ctrl flex items-center gap-2 cursor-pointer"
      >
        <RotateCcw size={12} strokeWidth={2} /> Rotate left
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onRotate("cw");
          close();
        }}
        className="w-full text-left px-3 py-1.5 text-xs text-ink-2 hover:bg-ctrl flex items-center gap-2 cursor-pointer"
      >
        <RotateCw size={12} strokeWidth={2} /> Rotate right
      </button>
      <button
        type="button"
        role="menuitem"
        disabled={!canDelete}
        onClick={() => {
          onDelete();
          close();
        }}
        className="w-full text-left px-3 py-1.5 text-xs text-danger hover:bg-ctrl disabled:opacity-30 flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
      >
        <Trash2 size={12} strokeWidth={2} /> Delete page
      </button>
    </div>
  );
}
