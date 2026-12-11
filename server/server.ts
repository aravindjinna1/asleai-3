import { bootstrap } from "./index";
import { logger } from "./utils/logger";

process.on("unhandledRejection", (reason) => {
  logger.error("Unhandled promise rejection", {
    error: reason instanceof Error ? reason.stack || reason.message : String(reason)
  });
});

bootstrap().catch((err) => {
  logger.error("Fatal server startup error", {
    error: err instanceof Error ? err.stack || err.message : String(err)
  });
  process.exit(1);
});


