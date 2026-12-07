import { describe, it, expect } from "vitest";
import {
  isAllowedExternalUrl,
  isAppPageUrl,
  isTrustedSenderUrl,
  type AppOrigin,
} from "./app-url";

const packaged: AppOrigin = {
  rendererIndexUrl: "file:///Applications/App.app/out/renderer/index.html",
};
const dev: AppOrigin = {
  devServerUrl: "http://localhost:5173/",
  rendererIndexUrl: "file:///repo/out/renderer/index.html",
};

describe("isTrustedSenderUrl", () => {
  it("accepts the bundled renderer and files beside it", () => {
    expect(isTrustedSenderUrl(packaged.rendererIndexUrl, packaged)).toBe(true);
    expect(
      isTrustedSenderUrl(
        "file:///Applications/App.app/out/renderer/index.html#x",
        packaged,
      ),
    ).toBe(true);
  });

  it("requires a host-less file: URL (rejects file://localhost/…)", () => {
    expect(
      isTrustedSenderUrl(
        "file://localhost/Applications/App.app/out/renderer/index.html",
        packaged,
      ),
    ).toBe(false);
  });

  it("accepts a percent-encoded app path", () => {
    const spaced: AppOrigin = {
      rendererIndexUrl:
        "file:///Applications/My%20App.app/out/renderer/index.html",
    };
    expect(isTrustedSenderUrl(spaced.rendererIndexUrl, spaced)).toBe(true);
  });

  it.skipIf(process.platform !== "win32" && process.platform !== "darwin")(
    "accepts a case difference in the app path on case-insensitive systems",
    () => {
      expect(
        isTrustedSenderUrl(
          "file:///applications/app.app/out/renderer/index.html",
          packaged,
        ),
      ).toBe(true);
    },
  );

  it("rejects a path outside the renderer directory", () => {
    expect(
      isTrustedSenderUrl(
        "file:///Applications/App.app/out/renderer-evil/index.html",
        packaged,
      ),
    ).toBe(false);
    expect(
      isTrustedSenderUrl(
        "file:///Applications/App.app/out/renderer/../../etc/passwd",
        packaged,
      ),
    ).toBe(false);
  });

  it("rejects other file:// pages and remote origins when packaged", () => {
    expect(isTrustedSenderUrl("file:///tmp/evil.html", packaged)).toBe(false);
    expect(
      isTrustedSenderUrl(
        "file:///Applications/App.app/out/renderer/../evil.html",
        packaged,
      ),
    ).toBe(false);
    expect(isTrustedSenderUrl("https://example.com/", packaged)).toBe(false);
    expect(isTrustedSenderUrl("about:blank", packaged)).toBe(false);
    expect(isTrustedSenderUrl("", packaged)).toBe(false);
  });

  it("accepts only the dev server origin in dev", () => {
    expect(isTrustedSenderUrl("http://localhost:5173/index.html", dev)).toBe(
      true,
    );
    expect(isTrustedSenderUrl("http://localhost:9999/", dev)).toBe(false);
    expect(
      isTrustedSenderUrl("file:///repo/out/renderer/index.html", dev),
    ).toBe(false);
  });
});

describe("isAppPageUrl", () => {
  it("allows only the bundled index.html when packaged", () => {
    expect(isAppPageUrl(packaged.rendererIndexUrl, packaged)).toBe(true);
    expect(
      isAppPageUrl("file:///Users/me/Downloads/report.pdf", packaged),
    ).toBe(false);
    expect(isAppPageUrl("https://github.com/", packaged)).toBe(false);
    expect(
      isAppPageUrl(
        "file://localhost/Applications/App.app/out/renderer/index.html",
        packaged,
      ),
    ).toBe(false);
    expect(isAppPageUrl("about:blank", packaged)).toBe(false);
    expect(isAppPageUrl("", packaged)).toBe(false);
  });

  it("accepts an encoded app path", () => {
    const spaced: AppOrigin = {
      rendererIndexUrl:
        "file:///Applications/My%20App.app/out/renderer/index.html",
    };
    expect(isAppPageUrl(spaced.rendererIndexUrl, spaced)).toBe(true);
  });

  it("allows same-origin navigation (HMR reloads) in dev", () => {
    expect(isAppPageUrl("http://localhost:5173/", dev)).toBe(true);
    expect(isAppPageUrl("file:///Users/me/report.pdf", dev)).toBe(false);
  });
});

describe("isAllowedExternalUrl", () => {
  it("allows https github.com only", () => {
    expect(
      isAllowedExternalUrl(
        "https://github.com/Tyler-Reagan/pdf-decomposer/releases/latest",
      ),
    ).toBe(true);
    expect(isAllowedExternalUrl("http://github.com/")).toBe(false);
    expect(isAllowedExternalUrl("https://github.com.evil.io/")).toBe(false);
    expect(isAllowedExternalUrl("file:///etc/passwd")).toBe(false);
    expect(isAllowedExternalUrl("not a url")).toBe(false);
  });
});
