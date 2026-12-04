import type { Request, Response } from "express";
import { createContactRepo } from "../db/contacts.repo";
import {
  extractTokenFromRequest,
  verifyAccessTokenPayload
} from "../middleware/auth.middleware";
import type { ContactCategory, ContactPriority } from "../../shared/types";

export async function createContactController(req: Request, res: Response): Promise<void> {
  const token = extractTokenFromRequest(req);
  const authenticated = verifyAccessTokenPayload(token);

  const body = req.body as {
    fullName: string;
    email: string;
    category: ContactCategory;
    priority: ContactPriority;
    subject: string;
    message: string;
    pageSource?: string;
  };

  const contact = await createContactRepo({
    userId: authenticated?.userId || null,
    fullName: body.fullName,
    email: body.email,
    category: body.category,
    priority: body.priority,
    subject: body.subject,
    message: body.message,
    pageSource: body.pageSource || "/contact"
  });

  res.status(201).json({
    ok: true,
    contact,
    message: "Your inquiry has been logged in our 24/7 support queue."
  });
}
