import { describe, it, expect } from "vitest";
import { nextPageIndex } from "./pageGridNav";

const total = 8;
const cols = 4;
const move = (key: string, current: number) =>
  nextPageIndex({ key, current, total, cols });

describe("nextPageIndex", () => {
  it("moves one page left and right", () => {
    expect(move("ArrowRight", 2)).toBe(3);
    expect(move("ArrowLeft", 2)).toBe(1);
  });

  it("moves one row up and down", () => {
    expect(move("ArrowDown", 2)).toBe(6);
    expect(move("ArrowUp", 6)).toBe(2);
  });

  it("clamps at both ends", () => {
    expect(move("ArrowLeft", 0)).toBe(0);
    expect(move("ArrowRight", total - 1)).toBe(total - 1);
    expect(move("ArrowDown", total - 2)).toBe(total - 1);
    expect(move("ArrowUp", 1)).toBe(0);
  });

  it("returns null for other keys", () => {
    expect(move("Enter", 1)).toBeNull();
    expect(move("a", 1)).toBeNull();
  });

  it("returns null when there are no pages", () => {
    expect(
      nextPageIndex({ key: "ArrowRight", current: 0, total: 0, cols }),
    ).toBe(null);
  });
});
