import type { Request, Response } from "express";
import { createReviewRepo } from "../db/reviews.repo";
import {
  extractTokenFromRequest,
  verifyAccessTokenPayload
} from "../middleware/auth.middleware";

export async function createReviewController(req: Request, res: Response): Promise<void> {
  const token = extractTokenFromRequest(req);
  const authenticated = verifyAccessTokenPayload(token);

  const body = req.body as {
    name: string;
    city: string;
    country: string;
    company: string;
    role: string;
    track: "product" | "consulting";
    roundsCleared?: string;
    workflowUsed?: string;
    breakthrough?: string;
    shortQuote?: string;
    description: string;
  };

  await createReviewRepo({
    userId: authenticated?.userId || null,
    submitterEmail: authenticated?.email || null,
    name: body.name,
    city: body.city,
    country: body.country,
    company: body.company,
    role: body.role,
    track: body.track,
    roundsCleared: body.roundsCleared,
    workflowUsed: body.workflowUsed,
    breakthrough: body.breakthrough,
    shortQuote: body.shortQuote,
    description: body.description
  });

  res.status(201).json({
    ok: true,
    message:
      "Thank you for sharing your experience! Our team will review your submission manually in the admin console."
  });
}
