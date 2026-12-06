import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function resolveFrontendFingerprint(): { buildId: string; version: string } {
  let version = "1.0.0";
  try {
    const pkgPath = path.join(process.cwd(), "package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as { version?: string };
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
    try {
      const buildIdPath = path.join(process.cwd(), ".next", "BUILD_ID");
      if (fs.existsSync(buildIdPath)) {
        buildId = fs.readFileSync(buildIdPath, "utf8").trim();
      }
    } catch {
      // Dev mode or non-standard build path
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
