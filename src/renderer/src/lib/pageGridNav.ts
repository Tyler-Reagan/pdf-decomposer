// Arrow-key movement across the page grid. Pure: the caller owns the cursor
// ref, selection and scrolling.

interface PageGridKeyInput {
  key: string;
  current: number;
  total: number;
  cols: number;
}

// The next cursor position for an arrow key, clamped to the page range, or
// null when the key isn't one of the four arrows (or there are no pages).
export function nextPageIndex({
  key,
  current,
  total,
  cols,
}: PageGridKeyInput): number | null {
  if (total <= 0) return null;
  const last = total - 1;
  switch (key) {
    case "ArrowRight":
      return Math.min(current + 1, last);
    case "ArrowLeft":
      return Math.max(current - 1, 0);
    case "ArrowDown":
      return Math.min(current + cols, last);
    case "ArrowUp":
      return Math.max(current - cols, 0);
    default:
      return null;
  }
}
