import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./main.css", import.meta.url), "utf8");
const dark = css.slice(0, css.indexOf('[data-theme="light"]'));
const light = css.slice(
  css.indexOf('[data-theme="light"]'),
  css.indexOf("@theme"),
);

type Oklch = [number, number, number];

function tokens(block: string): Record<string, Oklch> {
  const out: Record<string, Oklch> = {};
  for (const m of block.matchAll(
    /--([\w-]+):\s*oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\)\s*;/g,
  )) {
    out[m[1]] = [Number(m[2]), Number(m[3]), Number(m[4])];
  }
  return out;
}

function srgb([l, c, h]: Oklch): [number, number, number] {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const l3 = l_ ** 3;
  const m3 = m_ ** 3;
  const s3 = s_ ** 3;
  return [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.7076147 * s3,
  ];
}

function luminance(token: Oklch): number {
  const [r, g, b] = srgb(token).map((v) => {
    const x = Math.max(0, Math.min(1, v));
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Oklch, b: Oklch): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const surfaces = ["surf-1", "surf-2", "surf-3", "ctrl"];
const textTokens = [
  "ink-1",
  "ink-2",
  "ink-3",
  "ink-4",
  "acc-fg",
  "warn",
  "danger",
  "success",
];
const white: Oklch = [1, 0, 0];
const filledTokens = [
  "acc",
  "acc-hover",
  "acc-hi",
  "danger-solid",
  "danger-solid-hover",
  "danger-solid-active",
];

describe.each([
  ["dark", dark],
  ["light", light],
])("%s theme contrast", (_name, block) => {
  const t = tokens(block);

  it.each(textTokens)("%s text passes WCAG AA on every surface", (fg) => {
    expect(t[fg], `missing --${fg}`).toBeDefined();
    for (const surface of surfaces) {
      expect(t[surface], `missing --${surface}`).toBeDefined();
      expect(
        contrast(t[fg], t[surface]),
        `${fg} on ${surface}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(filledTokens)("white text passes WCAG AA on %s", (bg) => {
    expect(t[bg], `missing --${bg}`).toBeDefined();
    expect(contrast(white, t[bg]), `white on ${bg}`).toBeGreaterThanOrEqual(
      4.5,
    );
  });
});
