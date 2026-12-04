import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import {
  DEFAULT_WORKSPACE_OPACITY,
  FULL_OPAQUE_OPACITY,
  clampWorkspaceOpacity,
  computeWorkspaceCssAlphas,
  getEffectiveWindowOpacity,
  isWorkspaceRoute,
  stepWorkspaceOpacity
} from "@/shared/workspace-opacity";

const require = createRequire(import.meta.url);
const electronPolicy = require("../electron/electron-opacity-policy.js") as {
  DEFAULT_WORKSPACE_OPACITY: number;
  FULL_OPAQUE_OPACITY: number;
  isWorkspaceRoute: (rawUrlOrPath: string) => boolean;
  clampWorkspaceOpacity: (value: unknown) => number;
  stepWorkspaceOpacity: (current: unknown, delta: number) => number;
  getEffectiveWindowOpacity: (opts: {
    url: string;
    workspaceOpacity: unknown;
    workspaceActive: boolean;
  }) => number;
};

describe("workspace-only overlay opacity policy", () => {
  it("recognizes /workspace routes exclusively and never matches home, auth, or contact", () => {
    const workspaceCases = [
      "/workspace",
      "/workspace/",
      "/workspace/session-1",
      "http://localhost:3000/workspace",
      "http://localhost:3000/workspace?chat=abc"
    ];
    for (const target of workspaceCases) {
      expect(isWorkspaceRoute(target)).toBe(true);
      expect(electronPolicy.isWorkspaceRoute(target)).toBe(true);
    }

    const nonWorkspaceCases = [
      "/",
      "http://localhost:3000/",
      "http://localhost:3000/#pricing",
      "/auth",
      "/auth?mode=login",
      "http://localhost:3000/auth?mode=register",
      "/contact",
      "http://localhost:3000/contact",
      "/workspaces",
      "",
      "not-a-valid-url"
    ];
    for (const target of nonWorkspaceCases) {
      expect(isWorkspaceRoute(target)).toBe(false);
      expect(electronPolicy.isWorkspaceRoute(target)).toBe(false);
    }
  });

  it("forces full 1.0 opacity on all non-workspace routes even when workspaceOpacity is translucent", () => {
    for (const policy of [
      { getEffectiveWindowOpacity },
      { getEffectiveWindowOpacity: electronPolicy.getEffectiveWindowOpacity }
    ]) {
      expect(
        policy.getEffectiveWindowOpacity({
          url: "http://localhost:3000/",
          workspaceOpacity: 0.45,
          workspaceActive: false
        })
      ).toBe(FULL_OPAQUE_OPACITY);

      // Defense in depth: even if workspaceActive were stale true on /auth or /contact, URL guard keeps it opaque
      expect(
        policy.getEffectiveWindowOpacity({
          url: "http://localhost:3000/auth?mode=login",
          workspaceOpacity: 0.5,
          workspaceActive: true
        })
      ).toBe(FULL_OPAQUE_OPACITY);

      expect(
        policy.getEffectiveWindowOpacity({
          url: "http://localhost:3000/contact",
          workspaceOpacity: 0.35,
          workspaceActive: true
        })
      ).toBe(FULL_OPAQUE_OPACITY);
    }
  });

  it("keeps /workspace opaque while unauthenticated/loading and applies workspaceOpacity only when active", () => {
    expect(
      getEffectiveWindowOpacity({
        url: "http://localhost:3000/workspace",
        workspaceOpacity: 0.65,
        workspaceActive: false
      })
    ).toBe(1);

    expect(
      getEffectiveWindowOpacity({
        url: "http://localhost:3000/workspace",
        workspaceOpacity: 0.65,
        workspaceActive: true
      })
    ).toBe(0.65);

    expect(
      electronPolicy.getEffectiveWindowOpacity({
        url: "http://localhost:3000/workspace",
        workspaceOpacity: 0.65,
        workspaceActive: true
      })
    ).toBe(0.65);
  });

  it("clamps and steps workspace opacity cleanly without floating point drift", () => {
    expect(clampWorkspaceOpacity(undefined)).toBe(DEFAULT_WORKSPACE_OPACITY);
    expect(clampWorkspaceOpacity(0.1)).toBe(0.35);
    expect(clampWorkspaceOpacity(1.5)).toBe(1);
    expect(stepWorkspaceOpacity(0.8, -0.05)).toBe(0.75);
    expect(stepWorkspaceOpacity(0.75, 0.05)).toBe(0.8);
    expect(electronPolicy.stepWorkspaceOpacity(0.8, -0.05)).toBe(0.75);
  });

  it("computes workspace canvas, glass, and chrome alphas within readable bounds", () => {
    expect(computeWorkspaceCssAlphas(0.8)).toEqual({
      canvasAlpha: 0.8,
      glassAlpha: 0.8,
      chromeAlpha: 0.86
    });
    expect(computeWorkspaceCssAlphas(0.35)).toEqual({
      canvasAlpha: 0.35,
      glassAlpha: 0.42,
      chromeAlpha: 0.52
    });
    expect(computeWorkspaceCssAlphas(1)).toEqual({
      canvasAlpha: 0.96,
      glassAlpha: 0.95,
      chromeAlpha: 0.96
    });
  });
});
