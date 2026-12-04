const DEFAULT_WORKSPACE_OPACITY = 0.8;
const MIN_WORKSPACE_OPACITY = 0.35;
const MAX_WORKSPACE_OPACITY = 1;
const FULL_OPAQUE_OPACITY = 1;

function isWorkspaceRoute(rawUrlOrPath) {
  const input = String(rawUrlOrPath || "").trim();
  if (!input) return false;
  let pathname = "";
  try {
    pathname = input.startsWith("/") ? new URL(input, "http://localhost").pathname : new URL(input).pathname;
  } catch {
    return false;
  }
  return pathname === "/workspace" || pathname.startsWith("/workspace/");
}

function clampWorkspaceOpacity(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return DEFAULT_WORKSPACE_OPACITY;
  const clamped = Math.min(MAX_WORKSPACE_OPACITY, Math.max(MIN_WORKSPACE_OPACITY, numeric));
  return Math.round(clamped * 100) / 100;
}

function stepWorkspaceOpacity(current, delta) {
  const base = clampWorkspaceOpacity(current);
  return clampWorkspaceOpacity(base + Number(delta || 0));
}

function getEffectiveWindowOpacity({ url, workspaceOpacity, workspaceActive }) {
  if (!workspaceActive || !isWorkspaceRoute(url)) {
    return FULL_OPAQUE_OPACITY;
  }
  return clampWorkspaceOpacity(workspaceOpacity);
}

module.exports = {
  DEFAULT_WORKSPACE_OPACITY,
  MIN_WORKSPACE_OPACITY,
  MAX_WORKSPACE_OPACITY,
  FULL_OPAQUE_OPACITY,
  isWorkspaceRoute,
  clampWorkspaceOpacity,
  stepWorkspaceOpacity,
  getEffectiveWindowOpacity
};
