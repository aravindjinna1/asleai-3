import { bootstrap } from "./index";
import { logger } from "./utils/logger";

bootstrap().catch((err) => {
  logger.error("Fatal server startup error", {
    error: err instanceof Error ? err.stack || err.message : String(err)
  });
  process.exit(1);
});
