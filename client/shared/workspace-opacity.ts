export const DEFAULT_WORKSPACE_OPACITY = 0.8;
export const MIN_WORKSPACE_OPACITY = 0.35;
export const MAX_WORKSPACE_OPACITY = 1;
export const FULL_OPAQUE_OPACITY = 1;
export const WORKSPACE_OPACITY_STORAGE_KEY = "qr_workspace_opacity";

export function isWorkspaceRoute(rawUrlOrPath: string | null | undefined): boolean {
  const input = String(rawUrlOrPath || "").trim();
  if (!input) return false;
  let pathname = "";
  try {
    pathname = input.startsWith("/")
      ? new URL(input, "http://localhost").pathname
      : new URL(input).pathname;
  } catch {
    return false;
  }
  return pathname === "/workspace" || pathname.startsWith("/workspace/");
}

export function clampWorkspaceOpacity(value: unknown): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return DEFAULT_WORKSPACE_OPACITY;
  const clamped = Math.min(MAX_WORKSPACE_OPACITY, Math.max(MIN_WORKSPACE_OPACITY, numeric));
  return Math.round(clamped * 100) / 100;
}

export function stepWorkspaceOpacity(current: unknown, delta: number): number {
  const base = clampWorkspaceOpacity(current);
  return clampWorkspaceOpacity(base + delta);
}

export function getEffectiveWindowOpacity(options: {
  url: string | null | undefined;
  workspaceOpacity: unknown;
  workspaceActive: boolean;
}): number {
  if (!options.workspaceActive || !isWorkspaceRoute(options.url)) {
    return FULL_OPAQUE_OPACITY;
  }
  return clampWorkspaceOpacity(options.workspaceOpacity);
}

export function computeWorkspaceCssAlphas(opacity: unknown): {
  canvasAlpha: number;
  glassAlpha: number;
  chromeAlpha: number;
} {
  const clamped = clampWorkspaceOpacity(opacity);
  const canvasAlpha = Math.round(Math.max(0.35, Math.min(0.96, clamped)) * 100) / 100;
  const glassAlpha = Math.round(Math.max(0.42, Math.min(0.95, clamped)) * 100) / 100;
  const chromeAlpha = Math.round(Math.max(0.52, Math.min(0.96, clamped + 0.06)) * 100) / 100;
  return { canvasAlpha, glassAlpha, chromeAlpha };
}

export function getWorkspaceOpacityProgressPct(opacity: unknown): number {
  const clamped = clampWorkspaceOpacity(opacity);
  const span = MAX_WORKSPACE_OPACITY - MIN_WORKSPACE_OPACITY;
  if (span <= 0) return 100;
  const raw = ((clamped - MIN_WORKSPACE_OPACITY) / span) * 100;
  return Math.max(0, Math.min(100, Math.round(raw * 100) / 100));
}

export function formatWorkspaceOpacityPercent(opacity: unknown): string {
  return `${Math.round(clampWorkspaceOpacity(opacity) * 100)}%`;
}
