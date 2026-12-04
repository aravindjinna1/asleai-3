import type { Request, Response } from "express";
import { getRazorpayCredentials, isRazorpayConfigured } from "../config/env";
import { findUserRecordById } from "../db/users.repo";
import {
  extractTokenFromRequest,
  verifyAccessTokenPayload,
  type AuthenticatedUser
} from "../middleware/auth.middleware";
import {
  activateFreeTrialService,
  createRazorpayOrderService,
  verifyRazorpayPaymentService,
  type CreateOrderInput,
  type VerifyPaymentInput
} from "../services/razorpay.service";

async function resolveOptionalUser(req: Request): Promise<AuthenticatedUser | null> {
  if (req.user) return req.user;
  const token = extractTokenFromRequest(req);
  const decoded = verifyAccessTokenPayload(token);
  if (!decoded) return null;
  const dbUser = await findUserRecordById(decoded.userId);
  if (!dbUser || dbUser.status === "suspended") return null;
  return {
    userId: String(dbUser._id),
    email: dbUser.email,
    fullName: dbUser.fullName
  };
}

export async function getPaymentConfigController(_req: Request, res: Response): Promise<void> {
  const creds = getRazorpayCredentials();
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    enabled: isRazorpayConfigured(creds),
    keyId: creds.keyId
  });
}

export async function createOrderController(req: Request, res: Response): Promise<void> {
  const user = await resolveOptionalUser(req);
  const input = req.body as CreateOrderInput;
  const result = await createRazorpayOrderService(input, user);
  res.status(200).json({
    ok: true,
    ...result
  });
}

export async function verifyPaymentController(req: Request, res: Response): Promise<void> {
  const user = await resolveOptionalUser(req);
  const input = req.body as VerifyPaymentInput;
  const result = await verifyRazorpayPaymentService(input, user);
  res.status(200).json({
    ok: true,
    ...result
  });
}

export async function activateTrialController(req: Request, res: Response): Promise<void> {
  const user = await resolveOptionalUser(req);
  const body = req.body as {
    planId?: string;
    customerEmail?: string;
    customerName?: string;
  };
  const result = await activateFreeTrialService(body, user);
  res.status(200).json({
    ok: true,
    ...result
  });
}
