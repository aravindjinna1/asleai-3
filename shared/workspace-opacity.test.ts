import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_WORKSPACE_OPACITY,
  FULL_OPAQUE_OPACITY,
  MIN_WORKSPACE_OPACITY,
  clampWorkspaceOpacity,
  computeWorkspaceCssAlphas,
  formatWorkspaceOpacityPercent,
  getEffectiveWindowOpacity,
  getWorkspaceOpacityProgressPct,
  isWorkspaceRoute,
  stepWorkspaceOpacity
} from "./workspace-opacity";

test("isWorkspaceRoute matches only /workspace paths", () => {
  assert.equal(isWorkspaceRoute("/workspace"), true);
  assert.equal(isWorkspaceRoute("http://localhost:3000/workspace?chat=1"), true);
  assert.equal(isWorkspaceRoute("/"), false);
  assert.equal(isWorkspaceRoute("http://localhost:3000/auth?mode=login"), false);
  assert.equal(isWorkspaceRoute("http://localhost:3000/contact"), false);
  assert.equal(isWorkspaceRoute("/workspaces"), false);
});

test("non-workspace routes stay at 1.0 opacity regardless of workspaceOpacity", () => {
  assert.equal(
    getEffectiveWindowOpacity({
      url: "http://localhost:3000/",
      workspaceOpacity: 0.4,
      workspaceActive: true
    }),
    FULL_OPAQUE_OPACITY
  );
  assert.equal(
    getEffectiveWindowOpacity({
      url: "http://localhost:3000/auth?mode=login",
      workspaceOpacity: 0.55,
      workspaceActive: false
    }),
    FULL_OPAQUE_OPACITY
  );
});

test("workspace route applies clamped opacity only when workspaceActive is true", () => {
  assert.equal(
    getEffectiveWindowOpacity({
      url: "http://localhost:3000/workspace",
      workspaceOpacity: 0.65,
      workspaceActive: false
    }),
    FULL_OPAQUE_OPACITY
  );
  assert.equal(
    getEffectiveWindowOpacity({
      url: "http://localhost:3000/workspace",
      workspaceOpacity: 0.65,
      workspaceActive: true
    }),
    0.65
  );
  assert.equal(clampWorkspaceOpacity("invalid"), DEFAULT_WORKSPACE_OPACITY);
  assert.equal(stepWorkspaceOpacity(0.8, -0.05), 0.75);
  assert.deepEqual(computeWorkspaceCssAlphas(0.8), {
    canvasAlpha: 0.8,
    glassAlpha: 0.8,
    chromeAlpha: 0.86
  });
});

test("opacity progress percentage and label format cleanly across clamped bounds", () => {
  assert.equal(getWorkspaceOpacityProgressPct(MIN_WORKSPACE_OPACITY), 0);
  assert.equal(getWorkspaceOpacityProgressPct(FULL_OPAQUE_OPACITY), 100);
  assert.equal(getWorkspaceOpacityProgressPct(0.8), 69.23);
  assert.equal(getWorkspaceOpacityProgressPct(0.1), 0);
  assert.equal(getWorkspaceOpacityProgressPct(2.0), 100);
  assert.equal(formatWorkspaceOpacityPercent(0.8), "80%");
  assert.equal(formatWorkspaceOpacityPercent(0.35), "35%");
  assert.equal(formatWorkspaceOpacityPercent(1), "100%");
});
