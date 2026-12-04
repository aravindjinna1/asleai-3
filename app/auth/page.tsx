import { AuthShell, type AuthMode } from "@/client/components/AuthShell";

export const dynamic = "force-dynamic";

interface AuthPageProps {
  searchParams?: Promise<{ mode?: string; token?: string }>;
}

function resolveInitialMode(modeParam?: string, tokenParam?: string): AuthMode {
  const clean = (modeParam || "").trim().toLowerCase();
  if (tokenParam && tokenParam.trim()) return "reset";
  if (clean === "register") return "register";
  if (clean === "forgot") return "forgot";
  if (clean === "reset") return "reset";
  return "login";
}

export default async function AuthPage({ searchParams }: AuthPageProps) {
  const params = searchParams ? await searchParams : {};
  const initialToken = typeof params.token === "string" ? params.token.trim() : "";
  const initialMode = resolveInitialMode(
    typeof params.mode === "string" ? params.mode : undefined,
    initialToken
  );

  return <AuthShell initialMode={initialMode} initialToken={initialToken} />;
}
