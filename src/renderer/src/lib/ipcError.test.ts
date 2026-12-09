import { describe, it, expect } from "vitest";
import { ipcErrorMessage } from "./ipcError";

describe("ipcErrorMessage", () => {
  it("strips Electron's remote-method prefix", () => {
    const err = new Error(
      "Error invoking remote method 'get-pdf-info': Error: This PDF is password-protected.",
    );
    expect(ipcErrorMessage(err)).toBe("This PDF is password-protected.");
  });

  it("strips the prefix when there is no inner 'Error: '", () => {
    const err = new Error("Error invoking remote method 'x': boom");
    expect(ipcErrorMessage(err)).toBe("boom");
  });

  it("leaves ordinary messages alone and falls back for non-errors", () => {
    expect(ipcErrorMessage(new Error("plain"))).toBe("plain");
    expect(ipcErrorMessage(undefined, "fallback")).toBe("fallback");
  });
});
