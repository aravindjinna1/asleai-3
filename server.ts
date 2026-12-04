import { bootstrap } from "./server/index";
import { logger } from "./server/utils/logger";

bootstrap().catch((err) => {
  logger.error("Fatal server startup error", {
    error: err instanceof Error ? err.stack || err.message : String(err)
  });
  process.exit(1);
});
