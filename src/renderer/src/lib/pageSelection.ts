// Page-selection set math shared by the mouse and keyboard paths.

// Every index between the anchor and the clicked/targeted index, inclusive.
export function rangeSet(anchor: number, index: number): Set<number> {
  const from = Math.min(anchor, index);
  const to = Math.max(anchor, index);
  const range = new Set<number>();
  for (let i = from; i <= to; i++) range.add(i);
  return range;
}

// A copy of `current` with `index` added when absent, removed when present.
export function toggleInSet(
  current: ReadonlySet<number>,
  index: number,
): Set<number> {
  const next = new Set(current);
  if (next.has(index)) next.delete(index);
  else next.add(index);
  return next;
}
