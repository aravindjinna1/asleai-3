import express, { type Express } from "express";
import compression from "compression";
import cookieParser from "cookie-parser";
import {
  createCorsMiddleware,
  permissionsPolicyMiddleware,
  requestIdMiddleware,
  securityHeadersMiddleware
} from "./middleware/security.middleware";
import { generalApiLimiter } from "./middleware/rateLimit.middleware";
import { errorMiddleware } from "./utils/errors";
import { authRouter } from "./routes/auth.routes";
import { chatsRouter } from "./routes/chats.routes";
import { bookmarksRouter } from "./routes/bookmarks.routes";
import { settingsRouter } from "./routes/settings.routes";
import { aiRouter } from "./routes/ai.routes";
import { healthRouter } from "./routes/health.routes";
import { contactRouter } from "./routes/contact.routes";
import { assistantRouter } from "./routes/assistant.routes";
import { pricingRouter } from "./routes/pricing.routes";
import { adminRouter } from "./routes/admin.routes";
import { paymentsRouter } from "./routes/payments.routes";
import { profileRouter } from "./routes/profile.routes";
import { usageTimerRouter } from "./routes/usage-timer.routes";
import { reviewsRouter } from "./routes/reviews.routes";

export function createApiApp(): Express {
  const app = express();

  app.set("trust proxy", 1);
  app.use(securityHeadersMiddleware);
  app.use(permissionsPolicyMiddleware);
  app.use(requestIdMiddleware);
  app.use(
    compression({
      filter: (req, res) => {
        if (
          req.path.includes("/chat/stream") ||
          req.path.includes("/assistant/chat") ||
          req.path.includes("/pricing/stream")
        ) {
          return false;
        }
        return compression.filter(req, res);
      }
    })
  );

  // Scoped middleware for /api/* so Next.js SSR GET & WebSocket paths remain fast & untouched
  app.use("/api", createCorsMiddleware());
  app.use("/api", cookieParser());
  app.use("/api", express.json({ limit: "25mb" }));
  app.use("/api", generalApiLimiter);

  app.use("/api/auth", authRouter);
  app.use("/api/chats", chatsRouter);
  app.use("/api/bookmarks", bookmarksRouter);
  app.use("/api/settings", settingsRouter);
  app.use("/api/contact", contactRouter);
  app.use("/api/assistant", assistantRouter);
  app.use("/api/pricing", pricingRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api/profile", profileRouter);
  app.use("/api/usage-timer", usageTimerRouter);
  app.use("/api/reviews", reviewsRouter);
  app.use("/api", paymentsRouter);
  app.use("/api", aiRouter);
  app.use("/api", healthRouter);

  app.use("/api", (_req, res) => {
    res.status(404).json({ ok: false, code: "NOT_FOUND", error: "API endpoint not found." });
  });

  app.use(errorMiddleware);

  return app;
}
