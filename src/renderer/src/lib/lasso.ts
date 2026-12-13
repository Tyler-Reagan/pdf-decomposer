// Geometry and auto-scroll math for drag-select ("lasso") on the page grid.
// The component keeps the DOM reads/writes; only the arithmetic lives here.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Point {
  x: number;
  y: number;
}

export function normalizeRect(origin: Point, point: Point): Rect {
  return {
    x: Math.min(origin.x, point.x),
    y: Math.min(origin.y, point.y),
    w: Math.abs(point.x - origin.x),
    h: Math.abs(point.y - origin.y),
  };
}

// Strict overlap, matching the previous inline hit test: a card that only
// touches the lasso edge does not count.
export function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  );
}

export function pagesInLasso(
  rect: Rect,
  boxes: ReadonlyMap<number, Rect>,
): Set<number> {
  const selected = new Set<number>();
  for (const [index, box] of boxes) {
    if (rectsIntersect(rect, box)) selected.add(index);
  }
  return selected;
}

interface AutoScrollInput {
  pointerY: number;
  top: number;
  bottom: number;
  zone: number;
  maxSpeed: number;
}

// Pixels to scroll this frame: positive near the bottom edge, negative near
// the top, zero elsewhere (including when the pointer is outside the box).
export function autoScrollDelta({
  pointerY,
  top,
  bottom,
  zone,
  maxSpeed,
}: AutoScrollInput): number {
  const distBottom = bottom - pointerY;
  const distTop = pointerY - top;

  if (distBottom < zone && distBottom >= 0) {
    return Math.round(maxSpeed * (1 - distBottom / zone));
  }
  if (distTop < zone && distTop >= 0) {
    return -Math.round(maxSpeed * (1 - distTop / zone));
  }
  return 0;
}
