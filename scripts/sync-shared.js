const fs = require("node:fs");
const path = require("node:path");

const ROOT_DIR = path.resolve(__dirname, "..");
const CLIENT_SHARED_DIR = path.join(ROOT_DIR, "client", "shared");
const SERVER_SHARED_DIR = path.join(ROOT_DIR, "server", "shared");

function syncSharedDirectories() {
  if (!fs.existsSync(CLIENT_SHARED_DIR)) {
    throw new Error(`Missing canonical shared directory at ${CLIENT_SHARED_DIR}`);
  }
  fs.mkdirSync(SERVER_SHARED_DIR, { recursive: true });

  const sourceFiles = new Set(
    fs
      .readdirSync(CLIENT_SHARED_DIR, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
  );

  // Remove orphaned files in server/shared
  for (const entry of fs.readdirSync(SERVER_SHARED_DIR, { withFileTypes: true })) {
    if (entry.isFile() && !sourceFiles.has(entry.name)) {
      fs.rmSync(path.join(SERVER_SHARED_DIR, entry.name), { force: true });
    }
  }

  let updatedCount = 0;
  for (const filename of sourceFiles) {
    const srcPath = path.join(CLIENT_SHARED_DIR, filename);
    const destPath = path.join(SERVER_SHARED_DIR, filename);
    const srcContent = fs.readFileSync(srcPath);
    const destExists = fs.existsSync(destPath);
    const destContent = destExists ? fs.readFileSync(destPath) : null;
    if (!destContent || !srcContent.equals(destContent)) {
      fs.writeFileSync(destPath, srcContent);
      updatedCount += 1;
    }
  }

  return { fileCount: sourceFiles.size, updatedCount };
}

if (require.main === module) {
  const result = syncSharedDirectories();
  console.log(
    `[sync-shared] Synced ${result.fileCount} shared module(s) from client/shared -> server/shared (${result.updatedCount} updated).`
  );
}

module.exports = { syncSharedDirectories };
