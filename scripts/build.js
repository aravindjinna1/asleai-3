const path = require("node:path");
const { spawnSync } = require("node:child_process");

const ROOT_DIR = path.resolve(__dirname, "..");

function resolveLocalBin(name) {
  const binName = process.platform === "win32" ? `${name}.cmd` : name;
  return path.join(ROOT_DIR, "node_modules", ".bin", binName);
}

function runStep(label, command, args, env) {
  const result = spawnSync(command, args, {
    cwd: ROOT_DIR,
    env,
    stdio: "inherit",
    shell: process.platform === "win32"
  });

  if (result.error) {
    console.error(`[build] Failed to start ${label}:`, result.error.message);
    process.exit(1);
  }
  if (typeof result.status === "number" && result.status !== 0) {
    process.exit(result.status);
  }
  if (result.signal) {
    console.error(`[build] ${label} terminated by signal ${result.signal}`);
    process.exit(1);
  }
}

const buildEnv = {
  ...process.env,
  NODE_ENV: "production"
};

runStep("server TypeScript build", resolveLocalBin("tsc"), ["-p", "tsconfig.server.json"], buildEnv);
runStep("Next.js production build", resolveLocalBin("next"), ["build"], buildEnv);
