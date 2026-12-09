import { describe, it, expect } from "vitest";
import { IPC, INVOKE_CHANNELS } from "./ipc";

const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

describe("IPC contract", () => {
  it("uses unique kebab-case channel values", () => {
    const values = Object.values(IPC);
    expect(new Set(values).size).toBe(values.length);
    for (const value of values) {
      expect(value).toMatch(KEBAB_CASE);
    }
  });

  it("lists every invoke channel in INVOKE_CHANNELS, and nothing else", () => {
    const invokeValues = Object.values(IPC).filter(
      (value) => value !== IPC.splitProgress,
    );
    // INVOKE_CHANNELS is built from the same constants; this catches a value
    // added to IPC but forgotten here (or the event channel leaking in).
    expect([...INVOKE_CHANNELS].sort()).toEqual([...invokeValues].sort());
    expect(INVOKE_CHANNELS).not.toContain(IPC.splitProgress);
  });

  it("exposes every INVOKE_CHANNELS entry as a value of IPC", () => {
    const values = new Set<string>(Object.values(IPC));
    for (const channel of INVOKE_CHANNELS) {
      expect(values.has(channel)).toBe(true);
    }
  });

  it("keeps the push event out of the invoke channels", () => {
    expect(IPC.splitProgress).toBe("split-progress");
    expect(
      (INVOKE_CHANNELS as readonly string[]).includes(IPC.splitProgress),
    ).toBe(false);
  });
});
