import { describe, it, expect } from "vitest";
import {
  autoScrollDelta,
  normalizeRect,
  pagesInLasso,
  rectsIntersect,
  type Rect,
} from "./lasso";

describe("normalizeRect", () => {
  it("builds a positive rect for a down-right drag", () => {
    expect(normalizeRect({ x: 10, y: 20 }, { x: 40, y: 60 })).toEqual({
      x: 10,
      y: 20,
      w: 30,
      h: 40,
    });
  });

  it("normalizes an up-left drag", () => {
    expect(normalizeRect({ x: 40, y: 60 }, { x: 10, y: 20 })).toEqual({
      x: 10,
      y: 20,
      w: 30,
      h: 40,
    });
  });
});

describe("rectsIntersect", () => {
  const base: Rect = { x: 10, y: 10, w: 20, h: 20 };

  it("detects overlap", () => {
    expect(rectsIntersect(base, { x: 25, y: 25, w: 10, h: 10 })).toBe(true);
  });

  it("detects containment", () => {
    expect(rectsIntersect(base, { x: 12, y: 12, w: 4, h: 4 })).toBe(true);
  });

  it("treats a shared edge as no overlap", () => {
    expect(rectsIntersect(base, { x: 30, y: 10, w: 10, h: 20 })).toBe(false);
    expect(rectsIntersect(base, { x: 10, y: 30, w: 20, h: 10 })).toBe(false);
  });

  it("rejects disjoint rects", () => {
    expect(rectsIntersect(base, { x: 100, y: 100, w: 5, h: 5 })).toBe(false);
  });
});

describe("pagesInLasso", () => {
  it("collects every overlapping page index", () => {
    const boxes = new Map<number, Rect>([
      [0, { x: 0, y: 0, w: 10, h: 10 }],
      [1, { x: 20, y: 0, w: 10, h: 10 }],
      [2, { x: 0, y: 20, w: 10, h: 10 }],
    ]);
    expect(pagesInLasso({ x: 5, y: 5, w: 20, h: 20 }, boxes)).toEqual(
      new Set([0, 1, 2]),
    );
  });

  it("returns an empty set when nothing overlaps", () => {
    const boxes = new Map<number, Rect>([[0, { x: 0, y: 0, w: 10, h: 10 }]]);
    expect(pagesInLasso({ x: 50, y: 50, w: 5, h: 5 }, boxes)).toEqual(
      new Set(),
    );
  });
});

describe("autoScrollDelta", () => {
  const box = { top: 100, bottom: 500, zone: 96, maxSpeed: 14 };

  it("scrolls down near the bottom edge", () => {
    expect(autoScrollDelta({ ...box, pointerY: 500 })).toBe(14);
    expect(autoScrollDelta({ ...box, pointerY: 470 })).toBe(10);
    expect(autoScrollDelta({ ...box, pointerY: 452 })).toBe(7);
  });

  it("scrolls up near the top edge", () => {
    expect(autoScrollDelta({ ...box, pointerY: 100 })).toBe(-14);
    expect(autoScrollDelta({ ...box, pointerY: 148 })).toBe(-7);
  });

  it("does not scroll in the middle or outside the box", () => {
    expect(autoScrollDelta({ ...box, pointerY: 300 })).toBe(0);
    expect(autoScrollDelta({ ...box, pointerY: 50 })).toBe(0);
    expect(autoScrollDelta({ ...box, pointerY: 600 })).toBe(0);
  });
});
