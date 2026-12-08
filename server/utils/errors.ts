import type { NextFunction, Request, Response } from "express";
import { isMongoConnectivityError } from "../db/resilience";
import { logger } from "./logger";

export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, status = 500, code = "INTERNAL_ERROR", details?: unknown) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class BadRequestError extends AppError {
  constructor(message: string, code = "BAD_REQUEST", details?: unknown) {
    super(message, 400, code, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(
    message = "Please sign in to access your Quick Round AI workspace and chat history.",
    code = "UNAUTHORIZED"
  ) {
    super(message, 401, code);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to perform this action.", code = "FORBIDDEN") {
    super(message, 403, code);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found.", code = "NOT_FOUND") {
    super(message, 404, code);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, code = "CONFLICT") {
    super(message, 409, code);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message: string, code = "TOO_MANY_REQUESTS") {
    super(message, 429, code);
  }
}

export class DatabaseUnavailableError extends AppError {
  constructor(
    message = "Database connection is currently unavailable. Please check MongoDB Atlas connectivity and try again.",
    code = "DB_UNAVAILABLE"
  ) {
    super(message, 503, code);
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = req.headers["x-request-id"] as string | undefined;

  if (err instanceof AppError) {
    if (err.status >= 500) {
      logger.error(err.message, { requestId, code: err.code, path: req.originalUrl });
    }
    res.status(err.status).json({
      ok: false,
      code: err.code,
      error: err.message,
      ...(err.details ? { details: err.details } : {})
    });
    return;
  }

  if (isMongoConnectivityError(err)) {
    const rawMsg = err instanceof Error ? err.message.split("\n")[0].trim() : "MongoDB Atlas unreachable.";
    logger.error("MongoDB Atlas unavailable during request", {
      requestId,
      path: req.originalUrl,
      err: rawMsg
    });
    res.status(503).json({
      ok: false,
      code: "DB_UNAVAILABLE",
      error: "Database connection is currently unavailable. Could not reach MongoDB Atlas; please try again shortly."
    });
    return;
  }

  const anyErr = err as { status?: number; statusCode?: number; code?: string; message?: string; type?: string };
  if (anyErr?.type === "entity.too.large") {
    res.status(413).json({
      ok: false,
      code: "PAYLOAD_TOO_LARGE",
      error: "Uploaded payload exceeds maximum allowed size."
    });
    return;
  }

  const status = anyErr?.status || anyErr?.statusCode || 500;
  const message =
    status >= 500 && process.env.NODE_ENV === "production"
      ? "An unexpected server error occurred."
      : anyErr?.message || "An unexpected error occurred.";

  logger.error("Unhandled Express error", {
    requestId,
    status,
    path: req.originalUrl,
    err: anyErr?.message || String(err)
  });

  if (!res.headersSent) {
    res.status(status).json({
      ok: false,
      code: anyErr?.code || "INTERNAL_ERROR",
      error: message
    });
  }
}
