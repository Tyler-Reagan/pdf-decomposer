import { describe, it, expect } from "vitest";
import { isTypingTarget, isInteractiveTarget } from "./keyboard";

// Minimal element stand-in: `closest` matches if any comma-separated part of
// the selector is one of `matches` (the element itself or an ancestor).
function el({
  tagName = "DIV",
  isContentEditable = false,
  matches = [] as string[],
} = {}): EventTarget {
  return {
    tagName,
    isContentEditable,
    closest: (selector: string) =>
      selector
        .split(",")
        .map((s) => s.trim())
        .some((s) => matches.includes(s))
        ? {}
        : null,
  } as unknown as EventTarget;
}

describe("isTypingTarget", () => {
  it.each(["INPUT", "TEXTAREA", "SELECT", "input"])(
    "%s is a typing target",
    (tagName) => {
      expect(isTypingTarget(el({ tagName }))).toBe(true);
    },
  );

  it("treats contenteditable as a typing target", () => {
    expect(isTypingTarget(el({ isContentEditable: true }))).toBe(true);
  });

  it("is false for plain elements, buttons, the window, and null", () => {
    expect(isTypingTarget(el())).toBe(false);
    expect(isTypingTarget(el({ tagName: "BUTTON" }))).toBe(false);
    expect(isTypingTarget({} as EventTarget)).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe("isInteractiveTarget", () => {
  it("includes typing targets", () => {
    expect(isInteractiveTarget(el({ tagName: "INPUT" }))).toBe(true);
  });

  it.each([
    "button",
    "a[href]",
    '[role="button"]',
    '[role="menuitem"]',
    '[role="option"]',
    '[role="checkbox"]',
  ])("matches %s on the element or an ancestor", (selector) => {
    expect(isInteractiveTarget(el({ matches: [selector] }))).toBe(true);
  });

  it("matches anything inside a dialog or aria-modal container", () => {
    expect(isInteractiveTarget(el({ matches: ['[role="dialog"]'] }))).toBe(
      true,
    );
    expect(isInteractiveTarget(el({ matches: ['[aria-modal="true"]'] }))).toBe(
      true,
    );
  });

  it("is false for the page body / grid and for non-elements", () => {
    expect(isInteractiveTarget(el({ tagName: "BODY" }))).toBe(false);
    expect(isInteractiveTarget(el({ matches: ["a"] }))).toBe(false); // <a> without href
    expect(isInteractiveTarget({} as EventTarget)).toBe(false);
    expect(isInteractiveTarget(null)).toBe(false);
  });
});
