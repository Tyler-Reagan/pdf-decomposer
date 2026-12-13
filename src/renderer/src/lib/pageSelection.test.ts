import { describe, it, expect } from "vitest";
import { rangeSet, toggleInSet } from "./pageSelection";

describe("rangeSet", () => {
  it("covers the inclusive range when dragging forward", () => {
    expect(rangeSet(2, 5)).toEqual(new Set([2, 3, 4, 5]));
  });

  it("covers the inclusive range when dragging backward", () => {
    expect(rangeSet(5, 2)).toEqual(new Set([2, 3, 4, 5]));
  });

  it("returns a single index when both ends match", () => {
    expect(rangeSet(3, 3)).toEqual(new Set([3]));
  });
});

describe("toggleInSet", () => {
  it("adds an absent index without mutating the input", () => {
    const current = new Set([1, 4]);
    const next = toggleInSet(current, 2);
    expect(next).toEqual(new Set([1, 2, 4]));
    expect(current).toEqual(new Set([1, 4]));
  });

  it("removes a present index", () => {
    expect(toggleInSet(new Set([1, 2, 3]), 2)).toEqual(new Set([1, 3]));
  });
});
