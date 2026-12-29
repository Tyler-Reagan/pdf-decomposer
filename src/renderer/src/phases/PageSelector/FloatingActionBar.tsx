import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useShallow } from "zustand/shallow";
import { usePdfStore } from "../../store/usePdfStore";
import { X, Plus, Trash2 } from "lucide-react";
import { isInteractiveTarget, isTypingTarget } from "../../lib/keyboard";
import {
  commonGroupFor,
  hasAssignedPages as anyGroupHasSelectedPages,
} from "../../lib/groupList";

interface FloatingActionBarProps {
  visible: boolean;
  // True while a save is in flight: edits must not slip in and be marked
  // saved by a commit that already captured the old page list.
  disabled?: boolean;
}

export function FloatingActionBar({
  visible,
  disabled = false,
}: FloatingActionBarProps) {
  const {
    selectedPageIndices,
    groups,
    createGroupFromPages,
    assignPagesToGroup,
    removePagesFromGroups,
    updateGroup,
    clearSelection,
  } = usePdfStore(
    useShallow((s) => ({
      selectedPageIndices: s.selectedPageIndices,
      groups: s.groups,
      createGroupFromPages: s.createGroupFromPages,
      assignPagesToGroup: s.assignPagesToGroup,
      removePagesFromGroups: s.removePagesFromGroups,
      updateGroup: s.updateGroup,
      clearSelection: s.clearSelection,
    })),
  );

  const [renamingGroupId, setRenamingGroupId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const renameInputRef = useRef<HTMLInputElement>(null);
  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (!visible) setRenamingGroupId(null);
  }

  const selected = useMemo(
    () => [...selectedPageIndices],
    [selectedPageIndices],
  );

  const commonGroup = commonGroupFor(selected, groups);

  const hasAssignedPages = anyGroupHasSelectedPages(
    selectedPageIndices,
    groups,
  );

  const startRename = useCallback((groupId: string, currentName: string) => {
    setRenamingGroupId(groupId);
    setRenameValue(currentName);
  }, []);

  const confirmRename = useCallback(() => {
    if (!renamingGroupId) return;
    const trimmed = renameValue.trim();
    if (trimmed) updateGroup(renamingGroupId, { name: trimmed });
    setRenamingGroupId(null);
    clearSelection();
  }, [renamingGroupId, renameValue, updateGroup, clearSelection]);

  const cancelRename = useCallback(() => {
    setRenamingGroupId(null);
  }, []);

  const handleCreateGroup = useCallback(() => {
    const group = createGroupFromPages(selected);
    startRename(group.id, group.name);
  }, [createGroupFromPages, selected, startRename]);

  const handleAssignToGroup = useCallback(
    (groupId: string) => {
      assignPagesToGroup(groupId, selected);
      clearSelection();
    },
    [assignPagesToGroup, selected, clearSelection],
  );

  const handleRemoveFromGroups = useCallback(() => {
    removePagesFromGroups(selected);
    clearSelection();
  }, [selected, removePagesFromGroups, clearSelection]);

  useEffect(() => {
    if (renamingGroupId) {
      const t = setTimeout(() => renameInputRef.current?.select(), 30);
      return () => clearTimeout(t);
    }
  }, [renamingGroupId]);

  useEffect(() => {
    if (!visible) return;
    const handler = (e: KeyboardEvent): void => {
      if (disabled) return;
      if (e.key === "Escape") {
        // A field or an open dialog gets Escape first (cancel/close it);
        // only a bare Escape clears the selection.
        if (isTypingTarget(e.target)) return;
        if (document.querySelector('[aria-modal="true"]')) return;
        e.preventDefault();
        if (renamingGroupId) cancelRename();
        else clearSelection();
        return;
      }

      // With focus on a button, link, field, or dialog, Enter/Delete/F2
      // belong to it (e.g. Enter on a focused Save button must save, not
      // create a group).
      if (isInteractiveTarget(e.target)) return;

      if (e.key === "Enter") {
        e.preventDefault();
        if (!renamingGroupId) handleCreateGroup();
        return;
      }
      if (e.key === "F2") {
        e.preventDefault();
        if (!renamingGroupId && commonGroup)
          startRename(commonGroup.id, commonGroup.name);
        return;
      }
      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        if (!renamingGroupId) handleRemoveFromGroups();
        return;
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [
    visible,
    disabled,
    renamingGroupId,
    commonGroup,
    handleCreateGroup,
    handleRemoveFromGroups,
    cancelRename,
    clearSelection,
    startRename,
  ]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.15, ease: "easeOut" }}
          data-tour="floating-bar"
          className="absolute bottom-4 left-3 right-3 z-30"
        >
          {renamingGroupId ? (
            /* ── Rename mode ── */
            <div className="bg-surf-2/90 backdrop-blur-md border border-acc/40 rounded-xl shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-bdr">
                <span className="text-ink-3 text-xs">
                  Name this output file
                </span>
                <button
                  onClick={cancelRename}
                  className="text-ink-4 hover:text-ink-2 transition-colors"
                  title="Cancel (Esc)"
                  aria-label="Cancel rename"
                >
                  <X size={13} strokeWidth={2} />
                </button>
              </div>

              <div className="px-3 py-2">
                <input
                  ref={renameInputRef}
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Enter") confirmRename();
                    if (e.key === "Escape") cancelRename();
                  }}
                  placeholder="Output file name…"
                  aria-label="Output file name"
                  className="w-full bg-ctrl text-ink-1 text-sm rounded-lg px-3 py-1.5 outline-none focus:ring-1 focus:ring-acc placeholder:text-ink-4"
                />
              </div>

              <div className="px-3 py-1.5 bg-surf-3/50 flex items-center justify-between">
                <span className="text-ink-4 text-[10px]">
                  ↵ confirm · Esc cancel
                </span>
                <button
                  onClick={confirmRename}
                  disabled={disabled}
                  className="text-acc-fg hover:text-acc-fg disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-medium transition-colors"
                >
                  Save
                </button>
              </div>
            </div>
          ) : (
            /* ── Selection mode ── */
            <div className="bg-surf-2/90 backdrop-blur-md border border-bdr-hi rounded-xl shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-bdr">
                <span className="text-ink-2 text-sm font-medium">
                  {selected.length} page{selected.length !== 1 ? "s" : ""}{" "}
                  selected
                </span>
                <button
                  onClick={clearSelection}
                  className="text-ink-4 hover:text-ink-2 transition-colors"
                  title="Dismiss (Esc)"
                  aria-label="Dismiss selection"
                >
                  <X size={13} strokeWidth={2} />
                </button>
              </div>

              {groups.length > 0 && (
                <div className="px-2 py-1 flex flex-col gap-0.5 max-h-36 overflow-y-auto">
                  {groups.map((group) => (
                    <button
                      key={group.id}
                      onClick={() => handleAssignToGroup(group.id)}
                      disabled={disabled}
                      aria-label={`Assign selected pages to ${group.name}`}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-ctrl disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-left w-full group/row"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                        style={{ backgroundColor: group.color }}
                      />
                      <span className="text-ink-1 text-xs font-medium truncate flex-1">
                        {group.name}
                      </span>
                      <span className="text-ink-4 text-[10px] flex-shrink-0 group-hover/row:text-ink-2 transition-colors">
                        {group.pageIndices.length}p
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div
                className={`px-2 py-2 flex items-center gap-1.5 ${groups.length > 0 ? "border-t border-bdr" : ""}`}
              >
                <button
                  onClick={handleCreateGroup}
                  disabled={disabled}
                  title="Create new output file (↵)"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-acc/15 hover:bg-acc/25 border border-acc/25 hover:border-acc/45 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-[11px] font-medium text-acc-fg flex-1"
                >
                  <Plus size={10} strokeWidth={2.5} />
                  New Output File
                </button>
                {hasAssignedPages && (
                  <button
                    onClick={handleRemoveFromGroups}
                    disabled={disabled}
                    title="Remove from output file (⌫)"
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-ctrl disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-[11px] font-medium text-ink-3 hover:text-ink-2 flex-shrink-0"
                  >
                    <Trash2 size={10} strokeWidth={2} />
                    Remove
                  </button>
                )}
              </div>

              <div className="px-3 py-1.5 bg-surf-3/50 border-t border-bdr/50">
                <span className="text-ink-4 text-[10px]">
                  ↵ new{commonGroup ? " · F2 rename" : ""} · ⌫ remove · Esc
                  dismiss
                </span>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
