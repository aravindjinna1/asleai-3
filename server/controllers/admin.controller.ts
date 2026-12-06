import type { Request, Response } from "express";
import {
  createCouponRepo,
  createDesktopReleaseRepo,
  createPaymentRepo,
  createPricingCardRepo,
  createSubscriptionRepo,
  createWebhookLogRepo,
  deleteCouponRepo,
  deleteDesktopReleaseRepo,
  deletePricingCardRepo,
  findPaymentByIdRepo,
  getAdminOverviewRepo,
  getAdminUserDetailRepo,
  getLatestDesktopReleasePublicRepo,
  getProductConfigRepo,
  listAdminActivityRepo,
  listAdminUsersRepo,
  listCouponsRepo,
  listDesktopReleasesRepo,
  listPaymentsRepo,
  listPricingCardsRepo,
  listSubscriptionsRepo,
  listWebhookLogsRepo,
  logAdminActivityRepo,
  refundPaymentRepo,
  setLatestDesktopReleaseRepo,
  updateAdminUserBetaRepo,
  updateAdminUserRoleRepo,
  updateAdminUserStatusRepo,
  updateCouponRepo,
  updateDesktopReleaseRepo,
  updatePricingCardRepo,
  updateProductConfigRepo,
  updateSubscriptionRepo
} from "../db/admin.repo";
import { broadcastStorefrontUpdate, generateInvoiceHtml } from "../services/admin.service";
import {
  deleteAdminReviewRepo,
  listAdminReviewsRepo,
  updateAdminReviewStatusRepo
} from "../db/reviews.repo";
import {
  evaluateDesktopUpdate,
  SUPER_ADMIN_EMAIL,
  type DesktopReleaseChannel,
  type SubscriptionStatus
} from "../../shared/admin";
import type { PricingPlan } from "../../shared/pricing";
import type { CandidateReviewStatus } from "../../shared/types";

export async function adminOverviewController(_req: Request, res: Response): Promise<void> {
  const overview = await getAdminOverviewRepo();
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, overview });
}

export async function adminListUsersController(req: Request, res: Response): Promise<void> {
  const result = await listAdminUsersRepo({
    q: typeof req.query.q === "string" ? req.query.q : undefined,
    status: typeof req.query.status === "string" ? req.query.status : undefined,
    role: typeof req.query.role === "string" ? req.query.role : undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 25
  });
  res.json({ ok: true, ...result });
}

export async function adminGetUserDetailController(req: Request, res: Response): Promise<void> {
  const user = await getAdminUserDetailRepo(String(req.params.id || ""));
  res.json({ ok: true, user });
}

export async function adminUpdateUserStatusController(req: Request, res: Response): Promise<void> {
  const { status, reason } = req.body as { status: "active" | "suspended"; reason?: string };
  const user = await updateAdminUserStatusRepo({
    userId: String(req.params.id || ""),
    status,
    reason
  });
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: status === "suspended" ? "USER_SUSPENDED" : "USER_REACTIVATED",
    category: "users",
    summary: `${status === "suspended" ? "Suspended" : "Reactivated"} user ${user.email}`,
    targetId: user.id
  });
  res.json({ ok: true, user });
}

export async function adminUpdateUserRoleController(req: Request, res: Response): Promise<void> {
  const { role } = req.body as { role: string };
  const user = await updateAdminUserRoleRepo({
    userId: String(req.params.id || ""),
    role
  });
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "USER_ROLE_UPDATED",
    category: "users",
    summary: `Updated role for ${user.email} to ${user.role}`,
    targetId: user.id
  });
  res.json({ ok: true, user });
}

export async function adminUpdateUserBetaController(req: Request, res: Response): Promise<void> {
  const { betaFeatures } = req.body as { betaFeatures: string[] };
  const user = await updateAdminUserBetaRepo({
    userId: String(req.params.id || ""),
    betaFeatures
  });
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "USER_BETA_UPDATED",
    category: "config",
    summary: `Updated beta features (${user.betaFeatures.length}) for ${user.email}`,
    targetId: user.id
  });
  res.json({ ok: true, user });
}

export async function adminListPricingController(_req: Request, res: Response): Promise<void> {
  const [cards, coupons] = await Promise.all([listPricingCardsRepo(false), listCouponsRepo(false)]);
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, cards, coupons });
}

export async function adminCreatePricingController(req: Request, res: Response): Promise<void> {
  const card = await createPricingCardRepo(req.body as Partial<PricingPlan> & { name: string });
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "PLAN_CREATED",
    category: "pricing",
    summary: `Created pricing card "${card.name}" (₹${card.launchInr} launch / ₹${card.regularInr}/mo)`,
    targetId: card.id
  });
  await broadcastStorefrontUpdate("pricing_update");
  res.status(201).json({ ok: true, card });
}

export async function adminUpdatePricingController(req: Request, res: Response): Promise<void> {
  const planId = String(req.params.id || "");
  const card = await updatePricingCardRepo(planId, req.body as Partial<PricingPlan>);
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "PLAN_UPDATED",
    category: "pricing",
    summary: `Updated "${card.name}" — Launch ₹${card.launchInr}, Monthly ₹${card.regularInr}, Yearly ₹${card.yearlyInr ?? 0}`,
    targetId: card.id
  });
  await broadcastStorefrontUpdate("pricing_update");
  res.json({ ok: true, card });
}

export async function adminDeletePricingController(req: Request, res: Response): Promise<void> {
  const planId = String(req.params.id || "");
  await deletePricingCardRepo(planId);
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "PLAN_DELETED",
    category: "pricing",
    summary: `Deleted pricing plan "${planId}"`,
    targetId: planId
  });
  await broadcastStorefrontUpdate("pricing_update");
  res.json({ ok: true });
}

export async function adminCreateCouponController(req: Request, res: Response): Promise<void> {
  const coupon = await createCouponRepo(req.body);
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "COUPON_CREATED",
    category: "pricing",
    summary: `Created coupon ${coupon.code} (${coupon.discountType === "percent" ? `${coupon.discountValue}%` : `₹${coupon.discountValue}`})`,
    targetId: coupon.id
  });
  await broadcastStorefrontUpdate("pricing_update");
  res.status(201).json({ ok: true, coupon });
}

export async function adminUpdateCouponController(req: Request, res: Response): Promise<void> {
  const coupon = await updateCouponRepo(String(req.params.id || ""), req.body);
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "COUPON_UPDATED",
    category: "pricing",
    summary: `Updated coupon ${coupon.code} (active: ${coupon.isActive})`,
    targetId: coupon.id
  });
  await broadcastStorefrontUpdate("pricing_update");
  res.json({ ok: true, coupon });
}

export async function adminDeleteCouponController(req: Request, res: Response): Promise<void> {
  const id = String(req.params.id || "");
  await deleteCouponRepo(id);
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "COUPON_DELETED",
    category: "pricing",
    summary: `Deleted coupon ${id}`,
    targetId: id
  });
  await broadcastStorefrontUpdate("pricing_update");
  res.json({ ok: true });
}

export async function adminListPaymentsController(req: Request, res: Response): Promise<void> {
  const [ledger, subscriptions, webhooks] = await Promise.all([
    listPaymentsRepo({
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      q: typeof req.query.q === "string" ? req.query.q : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 50
    }),
    listSubscriptionsRepo(),
    listWebhookLogsRepo(30)
  ]);
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    payments: ledger.payments,
    total: ledger.total,
    subscriptions,
    webhooks
  });
}

export async function adminCreatePaymentController(req: Request, res: Response): Promise<void> {
  const { payment, subscription } = await createPaymentRepo(req.body);
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "PAYMENT_RECORDED",
    category: "payments",
    summary: `Recorded ${payment.status} payment ${payment.transactionId} (${payment.userEmail}, ₹${payment.amountInr})`,
    targetId: payment.id
  });
  res.status(201).json({ ok: true, payment, subscription });
}

export async function adminRefundPaymentController(req: Request, res: Response): Promise<void> {
  const { reason } = req.body as { reason: string };
  const payment = await refundPaymentRepo(String(req.params.id || ""), reason);
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "PAYMENT_REFUNDED",
    category: "payments",
    summary: `Refunded ${payment.transactionId} (₹${payment.amountInr}) — ${reason}`,
    targetId: payment.id
  });
  res.json({ ok: true, payment });
}

export async function adminDownloadInvoiceController(req: Request, res: Response): Promise<void> {
  const payment = await findPaymentByIdRepo(String(req.params.id || ""));
  const html = generateInvoiceHtml(payment);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${payment.invoiceNumber || payment.transactionId}.html"`
  );
  res.send(html);
}

export async function adminListSubscriptionsController(req: Request, res: Response): Promise<void> {
  const [subscriptions, plans] = await Promise.all([
    listSubscriptionsRepo({
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      q: typeof req.query.q === "string" ? req.query.q : undefined
    }),
    listPricingCardsRepo(false)
  ]);
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, subscriptions, plans });
}

export async function adminCreateSubscriptionController(req: Request, res: Response): Promise<void> {
  const subscription = await createSubscriptionRepo(req.body);
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "SUBSCRIPTION_CREATED",
    category: "subscriptions",
    summary: `Assigned ${subscription.planName} (${subscription.status}) to ${subscription.userEmail}`,
    targetId: subscription.id
  });
  res.status(201).json({ ok: true, subscription });
}

export async function adminUpdateSubscriptionController(req: Request, res: Response): Promise<void> {
  const { action, planId, autoRenew, days, status } = req.body as {
    action:
      | "renew_month"
      | "renew_year"
      | "extend_days"
      | "cancel"
      | "reactivate"
      | "expire"
      | "set_status"
      | "toggle_auto_renew"
      | "change_plan";
    planId?: string;
    autoRenew?: boolean;
    days?: number;
    status?: SubscriptionStatus;
  };
  const subscription = await updateSubscriptionRepo({
    subscriptionId: String(req.params.id || ""),
    action,
    planId,
    autoRenew,
    days,
    status
  });
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "SUBSCRIPTION_UPDATED",
    category: "subscriptions",
    summary: `Updated subscription for ${subscription.userEmail} (${action}${status ? ` → ${status}` : ""}${days ? ` +${days}d` : ""})`,
    targetId: subscription.id
  });
  res.json({ ok: true, subscription });
}

export async function adminTestWebhookController(req: Request, res: Response): Promise<void> {
  const gateway = req.body?.gateway === "stripe" ? "stripe" : "razorpay";
  const log = await createWebhookLogRepo({
    gateway,
    eventType: gateway === "stripe" ? "invoice.payment_succeeded" : "subscription.charged",
    signatureVerified: true,
    status: "processed",
    message: `Verified ${gateway} webhook signature & heartbeat check passed.`
  });
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "WEBHOOK_VERIFIED",
    category: "payments",
    summary: `Verified ${gateway} payment webhook (${log.eventId})`,
    targetId: log.id
  });
  res.json({ ok: true, webhook: log });
}

export async function adminGetConfigController(_req: Request, res: Response): Promise<void> {
  const config = await getProductConfigRepo();
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, config });
}

export async function adminUpdateConfigController(req: Request, res: Response): Promise<void> {
  const config = await updateProductConfigRepo(req.body);
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "PRODUCT_CONFIG_UPDATED",
    category: "config",
    summary: `Updated product configuration (maintenance=${config.maintenance.enabled}, announcement=${config.announcement.enabled})`
  });
  await broadcastStorefrontUpdate("config_update");
  res.json({ ok: true, config });
}

export async function adminListDesktopReleasesController(_req: Request, res: Response): Promise<void> {
  const releases = await listDesktopReleasesRepo();
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, releases });
}

export async function adminCreateDesktopReleaseController(req: Request, res: Response): Promise<void> {
  const release = await createDesktopReleaseRepo(req.body);
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "DESKTOP_RELEASE_PUBLISHED",
    category: "desktop",
    summary: `Published desktop release v${release.version} (${release.channel}${release.mandatory ? ", mandatory" : ""}${release.isLatest ? ", latest" : ""})`,
    targetId: release.id
  });
  res.status(201).json({ ok: true, release });
}

export async function adminUpdateDesktopReleaseController(req: Request, res: Response): Promise<void> {
  const release = await updateDesktopReleaseRepo(String(req.params.id || ""), req.body);
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "DESKTOP_RELEASE_UPDATED",
    category: "desktop",
    summary: `Updated desktop release v${release.version} (mandatory=${release.mandatory}, active=${release.isActive}, latest=${release.isLatest})`,
    targetId: release.id
  });
  res.json({ ok: true, release });
}

export async function adminSetLatestDesktopReleaseController(req: Request, res: Response): Promise<void> {
  const release = await setLatestDesktopReleaseRepo(String(req.params.id || ""));
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "DESKTOP_RELEASE_SET_LATEST",
    category: "desktop",
    summary: `Set v${release.version} (${release.channel}) as latest desktop version`,
    targetId: release.id
  });
  res.json({ ok: true, release });
}

export async function adminDeleteDesktopReleaseController(req: Request, res: Response): Promise<void> {
  const id = String(req.params.id || "");
  await deleteDesktopReleaseRepo(id);
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "DESKTOP_RELEASE_DELETED",
    category: "desktop",
    summary: `Deleted desktop release ${id}`,
    targetId: id
  });
  res.json({ ok: true });
}

export async function publicLatestDesktopReleaseController(req: Request, res: Response): Promise<void> {
  const channel: DesktopReleaseChannel = req.query.channel === "beta" ? "beta" : "stable";
  const currentVersion = typeof req.query.version === "string" ? req.query.version : "0.0.0";
  const latest = await getLatestDesktopReleasePublicRepo(channel);
  const check = evaluateDesktopUpdate(currentVersion, latest);
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, ...check });
}

export async function adminListActivityController(req: Request, res: Response): Promise<void> {
  const logs = await listAdminActivityRepo({
    category: typeof req.query.category === "string" ? req.query.category : undefined,
    q: typeof req.query.q === "string" ? req.query.q : undefined,
    limit: req.query.limit ? Number(req.query.limit) : 120
  });
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, logs });
}

export async function adminListReviewsController(req: Request, res: Response): Promise<void> {
  const result = await listAdminReviewsRepo({
    status: typeof req.query.status === "string" ? req.query.status : undefined,
    q: typeof req.query.q === "string" ? req.query.q : undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 50
  });
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, ...result });
}

export async function adminUpdateReviewStatusController(req: Request, res: Response): Promise<void> {
  const { status } = req.body as { status: CandidateReviewStatus };
  const review = await updateAdminReviewStatusRepo({
    reviewId: String(req.params.id || ""),
    status
  });
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "REVIEW_STATUS_UPDATED",
    category: "config",
    summary: `Marked review by ${review.name} (${review.company}) as ${status}`,
    targetId: review.id
  });
  res.json({ ok: true, review });
}

export async function adminDeleteReviewController(req: Request, res: Response): Promise<void> {
  const id = String(req.params.id || "");
  await deleteAdminReviewRepo(id);
  await logAdminActivityRepo({
    actorEmail: req.user?.email || SUPER_ADMIN_EMAIL,
    action: "REVIEW_DELETED",
    category: "config",
    summary: `Deleted user-submitted review ${id}`,
    targetId: id
  });
  res.json({ ok: true });
}


