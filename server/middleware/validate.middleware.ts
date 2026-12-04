import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { BadRequestError } from "../utils/errors";

export function validateBody<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const msg = firstIssue?.message || "Invalid request payload.";
      next(
        new BadRequestError(
          msg,
          "VALIDATION_ERROR",
          parsed.error.issues.map((i) => ({
            path: i.path.join("."),
            message: i.message
          }))
        )
      );
      return;
    }
    req.body = parsed.data;
    next();
  };
}
