import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function resolveFrontendFingerprint(): { buildId: string; version: string } {
  let version = "1.0.0";
  try {
    const pkgPath = path.join(process.cwd(), "package.json");
    const pkg = JSON.parse(
      fs.readFileSync(/*turbopackIgnore: true*/ pkgPath, "utf8")
    ) as { version?: string };
    if (pkg.version) version = pkg.version;
  } catch {
    // Fallback
  }

  let buildId =
    process.env.VERCEL_DEPLOYMENT_ID ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.NEXT_BUILD_ID ||
    "";

  if (!buildId) {
    for (const buildIdPath of [
      path.join(process.cwd(), ".next", "BUILD_ID"),
      path.join(process.cwd(), "client", ".next", "BUILD_ID")
    ]) {
      try {
        if (fs.existsSync(/*turbopackIgnore: true*/ buildIdPath)) {
          buildId = fs.readFileSync(/*turbopackIgnore: true*/ buildIdPath, "utf8").trim();
          if (buildId) break;
        }
      } catch {
        // Dev mode or non-standard build path
      }
    }
  }

  return {
    buildId: buildId || `v-${version}`,
    version
  };
}

export function GET() {
  const { buildId, version } = resolveFrontendFingerprint();
  return NextResponse.json(
    {
      ok: true,
      buildId,
      version,
      fingerprint: `${version}:${buildId}`
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0"
      }
    }
  );
}
