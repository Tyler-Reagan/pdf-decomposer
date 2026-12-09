// Should a window-level shortcut leave this keydown to the focused element?
// Duck-typed on the few Element members needed, so testable without a DOM.

interface ElementLike {
  tagName?: unknown;
  isContentEditable?: unknown;
  closest?: (selector: string) => unknown;
}

const TYPING_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

// Focus is somewhere that consumes text/editing keys itself.
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as ElementLike | null;
  if (!el || typeof el.tagName !== "string") return false;
  return (
    TYPING_TAGS.has(el.tagName.toUpperCase()) || el.isContentEditable === true
  );
}

const INTERACTIVE_SELECTOR = [
  "button",
  "a[href]",
  '[role="button"]',
  '[role="menuitem"]',
  '[role="option"]',
  '[role="checkbox"]',
  '[role="dialog"]',
  '[aria-modal="true"]',
].join(", ");

// Focus is on (or inside) something that gives Enter/Space/Delete/arrows
// their own meaning: a typing target, a control, or a dialog.
export function isInteractiveTarget(target: EventTarget | null): boolean {
  if (isTypingTarget(target)) return true;
  const el = target as ElementLike | null;
  if (!el || typeof el.closest !== "function") return false;
  return el.closest(INTERACTIVE_SELECTOR) != null;
}
