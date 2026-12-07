import fs from "fs";
import path from "path";

export function getSherpaPlatformPackageName(
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch
): string | null {
  const normalizedPlatform = platform === "win32" ? "win" : platform;
  if (
    (normalizedPlatform === "win" && (arch === "x64" || arch === "arm64" || arch === "ia32")) ||
    (normalizedPlatform === "darwin" && (arch === "x64" || arch === "arm64")) ||
    (normalizedPlatform === "linux" && (arch === "x64" || arch === "arm64"))
  ) {
    return `sherpa-onnx-${normalizedPlatform}-${arch}`;
  }
  return null;
}

export function prependDirToPathEnv(
  currentPath: string | undefined,
  dirToAdd: string,
  delimiter: string = path.delimiter
): string {
  const cleanDir = dirToAdd.trim();
  if (!cleanDir) return currentPath || "";
  const existing = (currentPath || "")
    .split(delimiter)
    .map((entry) => entry.trim())
    .filter(Boolean);
  const normalizedTarget = process.platform === "win32" ? cleanDir.toLowerCase() : cleanDir;
  const alreadyPresent = existing.some((entry) =>
    (process.platform === "win32" ? entry.toLowerCase() : entry) === normalizedTarget
  );
  if (alreadyPresent) return currentPath || cleanDir;
  return [cleanDir, ...existing].join(delimiter);
}

export function findSherpaNativePackageDir(
  startDirs: string[],
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch
): string | null {
  const pkgName = getSherpaPlatformPackageName(platform, arch);
  if (!pkgName) return null;

  for (const baseDir of startDirs) {
    if (!baseDir) continue;
    const candidates = [
      path.join(baseDir, pkgName),
      path.join(baseDir, "node_modules", pkgName)
    ];
    for (const candidate of candidates) {
      try {
        if (fs.existsSync(path.join(candidate, "sherpa-onnx.node"))) {
          return candidate;
        }
      } catch {
        // Ignore inaccessible paths
      }
    }
  }
  return null;
}

export function isMissingNativeSpeechAddonError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return (
    /Could not find sherpa-onnx-node/i.test(msg) ||
    /Cannot find module ['"]sherpa-onnx(?:-node|-[a-z0-9-]+)['"]/i.test(msg) ||
    /sherpa-onnx-node OnlineRecognizer export missing/i.test(msg)
  );
}
