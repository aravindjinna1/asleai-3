import type { Request, Response } from "express";
import {
  changeUserPasswordRepo,
  findUserOwnedPaymentByIdRepo,
  getUserProfileDashboardRepo,
  updateUserAccountNameRepo,
  updateUserSubscriptionAutoRenewRepo
} from "../db/profile.repo";
import { generateInvoiceHtml } from "../services/admin.service";

export async function getProfileDashboardController(req: Request, res: Response): Promise<void> {
  const profile = await getUserProfileDashboardRepo(req.user!.userId);
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, profile });
}

export async function updateProfileAccountController(req: Request, res: Response): Promise<void> {
  const { fullName } = req.body as { fullName: string };
  const user = await updateUserAccountNameRepo(req.user!.userId, fullName);
  res.json({ ok: true, user, message: "Display name updated." });
}

export async function changeProfilePasswordController(req: Request, res: Response): Promise<void> {
  const { currentPassword, newPassword } = req.body as {
    currentPassword?: string;
    newPassword: string;
  };
  await changeUserPasswordRepo({
    userId: req.user!.userId,
    currentPassword,
    newPassword
  });
  res.json({ ok: true, message: "Password updated successfully." });
}

export async function updateProfileSubscriptionController(
  req: Request,
  res: Response
): Promise<void> {
  const { autoRenew } = req.body as { autoRenew: boolean };
  const subscription = await updateUserSubscriptionAutoRenewRepo(
    req.user!.userId,
    req.user!.email,
    autoRenew
  );
  res.json({
    ok: true,
    subscription,
    message: autoRenew
      ? "Auto-renewal enabled for your subscription."
      : "Auto-renewal paused; your plan remains active until the end of the current period."
  });
}

export async function downloadOwnInvoiceController(req: Request, res: Response): Promise<void> {
  const paymentId = String(req.params.id || "");
  const payment = await findUserOwnedPaymentByIdRepo(
    req.user!.userId,
    req.user!.email,
    paymentId
  );
  const html = generateInvoiceHtml(payment);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `inline; filename="${payment.invoiceNumber}.html"`
  );
  res.send(html);
}
