import crypto from "crypto";
import Razorpay from "razorpay";
import {
  calculateCouponDiscountInr,
  calculatePlanPricing,
  clampPricingMonths,
  ILLUSTRATIVE_USD_TO_INR_RATE,
  type BillingCycle
} from "../../shared/pricing";
import type { PaymentRecordItem, SubscriptionRecordItem } from "../../shared/admin";
import { getRazorpayCredentials, getRazorpayCredentialsWithMeta } from "../config/env";
import { getCollections } from "../db/client";
import {
  docToPaymentItem,
  docToPricingPlan,
  docToSubscriptionItem,
  ensurePricingCardsSeeded,
  findActiveCouponByCodeRepo,
  logAdminActivityRepo,
  createWebhookLogRepo
} from "../db/admin.repo";
import { findUserByEmail } from "../db/users.repo";
import { activatePaidPlanTimerRepo } from "../db/usage-timer.repo";
import type { AuthenticatedUser } from "../middleware/auth.middleware";
import {
  AppError,
  BadRequestError,
  NotFoundError,
  UnauthorizedError
} from "../utils/errors";
import { logger } from "../utils/logger";
import {
  buildSafeReceipt,
  classifyRazorpayApiError,
  maskRazorpayKeyId,
  validateOrderAmountPaise,
  verifyRazorpaySignature
} from "./razorpay.helpers";

export interface RazorpayOrderCreateParams {
  amount: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}

export interface RazorpayOrderResponse {
  id: string;
  amount: number | string;
  currency: string;
  receipt?: string | null;
  status?: string;
}

export interface RazorpayClientLike {
  orders: {
    create(params: RazorpayOrderCreateParams): Promise<RazorpayOrderResponse>;
  };
}

export interface CreateOrderInput {
  planId?: string;
  billingCycle?: BillingCycle;
  months?: number;
  couponCode?: string;
  customerEmail?: string;
  customerName?: string;
  amount?: number;
  currency?: string;
  receipt?: string;
}

export interface CreateOrderResult {
  order_id: string;
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  key_id: string;
  planId?: string;
  planName?: string;
  billingCycle?: BillingCycle;
  months?: number;
  amountInr: number;
  discountInr: number;
  couponCode?: string;
}

export interface VerifyPaymentInput {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface VerifyPaymentResult {
  verified: true;
  alreadyVerified?: boolean;
  order_id: string;
  payment_id: string;
  payment: PaymentRecordItem;
  subscription?: SubscriptionRecordItem;
}

function createDefaultRazorpayClient(keyId: string, keySecret: string): RazorpayClientLike {
  const sdk = new Razorpay({
    key_id: keyId,
    key_secret: keySecret
  });
  return sdk as unknown as RazorpayClientLike;
}

export async function createRazorpayOrderService(
  input: CreateOrderInput,
  authUser?: AuthenticatedUser | null,
  customClient?: RazorpayClientLike
): Promise<CreateOrderResult> {
  const creds = getRazorpayCredentialsWithMeta();
  if (!creds.keyId || !creds.keySecret) {
    throw new UnauthorizedError(
      "Razorpay API credentials are missing or not configured on the server.",
      "RAZORPAY_AUTH_FAILED"
    );
  }

  let amountPaise = 0;
  let currency = String(input.currency || "INR").trim().toUpperCase() || "INR";
  let planId: string | undefined;
  let planName: string | undefined;
  let billingCycle: BillingCycle = input.billingCycle === "yearly" ? "yearly" : "monthly";
  let months = 1;
  let amountInr = 0;
  let discountInr = 0;
  let appliedCouponCode = "";

  if (input.planId) {
    await ensurePricingCardsSeeded();
    const { pricingCards } = await getCollections();
    const rawPlan = (await pricingCards.findOne({ id: input.planId.trim() })) as Record<
      string,
      unknown
    > | null;

    if (!rawPlan) {
      throw new NotFoundError(`Pricing plan "${input.planId}" was not found.`);
    }

    const plan = docToPricingPlan(rawPlan);
    if (plan.isActive === false) {
      throw new BadRequestError(`Pricing plan "${plan.name}" is currently disabled.`);
    }

    if (plan.isTrial) {
      throw new BadRequestError(
        "Free Trial plans do not require paid checkout. Activate your Free Trial directly.",
        "TRIAL_NO_PAYMENT_REQUIRED"
      );
    }

    months = billingCycle === "yearly" ? 12 : clampPricingMonths(input.months ?? 1);
    const breakdown = calculatePlanPricing(plan, months, billingCycle);
    let finalInr = breakdown.totalInr;

    const cleanCoupon = String(input.couponCode || "").trim().toUpperCase();
    if (cleanCoupon) {
      const coupon = await findActiveCouponByCodeRepo(cleanCoupon, plan.id);
      if (!coupon) {
        throw new BadRequestError(
          `Coupon "${cleanCoupon}" is invalid, expired, or not applicable to ${plan.name}.`,
          "INVALID_COUPON"
        );
      }
      discountInr = calculateCouponDiscountInr(breakdown.totalInr, coupon);
      finalInr = Math.max(0, Math.round(breakdown.totalInr - discountInr));
      appliedCouponCode = coupon.code;
    }

    amountInr = Math.round(finalInr);
    amountPaise = Math.round(amountInr * 100);
    planId = plan.id;
    planName = plan.name;
    currency = "INR";
  } else {
    const check = validateOrderAmountPaise(input.amount);
    if (!check.valid) {
      throw new BadRequestError(check.error, "INVALID_ORDER_AMOUNT");
    }
    amountPaise = check.amountPaise;
    amountInr = Math.round((amountPaise / 100) * 100) / 100;
  }

  const finalCheck = validateOrderAmountPaise(amountPaise);
  if (!finalCheck.valid) {
    throw new BadRequestError(finalCheck.error, "INVALID_ORDER_AMOUNT");
  }

  const receipt = buildSafeReceipt(input.receipt);
  const customerEmail = (authUser?.email || input.customerEmail || "").trim().toLowerCase();
  const customerName = (authUser?.fullName || input.customerName || "").trim();

  const razorpayClient =
    customClient || createDefaultRazorpayClient(creds.keyId, creds.keySecret);

  let createdOrder: RazorpayOrderResponse;
  try {
    createdOrder = await razorpayClient.orders.create({
      amount: finalCheck.amountPaise,
      currency,
      receipt,
      notes: {
        ...(planId ? { planId } : {}),
        ...(planName ? { planName } : {}),
        ...(planId ? { billingCycle, months: String(months) } : {}),
        ...(appliedCouponCode ? { couponCode: appliedCouponCode } : {}),
        ...(customerEmail ? { customerEmail } : {})
      }
    });
  } catch (err) {
    const classified = classifyRazorpayApiError(err);
    const rawErr = err as {
      statusCode?: number;
      error?: { code?: string; description?: string };
      message?: string;
    };
    logger.error("Razorpay order creation failed", {
      code: classified.code,
      statusCode: classified.statusCode,
      upstreamStatus: rawErr?.statusCode,
      upstreamCode: rawErr?.error?.code,
      upstreamDescription: rawErr?.error?.description || rawErr?.message,
      keyPrefix: maskRazorpayKeyId(creds.keyId),
      keySource: creds.source
    });
    throw new AppError(classified.message, classified.statusCode, classified.code);
  }

  if (!createdOrder?.id) {
    throw new AppError(
      "Razorpay returned an unexpected empty order response.",
      500,
      "RAZORPAY_ORDER_FAILED"
    );
  }

  const now = new Date();
  const { paymentOrders } = await getCollections();
  await paymentOrders.insertOne({
    razorpayOrderId: createdOrder.id,
    receipt: String(createdOrder.receipt || receipt),
    amountPaise: Number(createdOrder.amount || finalCheck.amountPaise),
    amountInr,
    currency: String(createdOrder.currency || currency),
    planId: planId || "custom",
    planName: planName || "Custom Order",
    billingCycle,
    months,
    ...(appliedCouponCode ? { couponCode: appliedCouponCode } : {}),
    discountInr,
    userId: authUser?.userId || "",
    customerEmail,
    customerName,
    status: "created",
    createdAt: now,
    updatedAt: now
  });

  return {
    order_id: createdOrder.id,
    id: createdOrder.id,
    amount: Number(createdOrder.amount || finalCheck.amountPaise),
    currency: String(createdOrder.currency || currency),
    receipt: String(createdOrder.receipt || receipt),
    key_id: creds.keyId,
    ...(planId ? { planId, planName, billingCycle, months } : {}),
    amountInr,
    discountInr,
    ...(appliedCouponCode ? { couponCode: appliedCouponCode } : {})
  };
}

export async function verifyRazorpayPaymentService(
  input: VerifyPaymentInput,
  authUser?: AuthenticatedUser | null
): Promise<VerifyPaymentResult> {
  const creds = getRazorpayCredentials();
  if (!creds.keySecret) {
    throw new AppError(
      "Razorpay verification secret is not configured on the server.",
      500,
      "RAZORPAY_SECRET_MISSING"
    );
  }

  const orderId = String(input.razorpay_order_id || "").trim();
  const paymentId = String(input.razorpay_payment_id || "").trim();
  const signature = String(input.razorpay_signature || "").trim();

  const signatureValid = verifyRazorpaySignature({
    orderId,
    paymentId,
    signature,
    keySecret: creds.keySecret
  });

  if (!signatureValid) {
    await createWebhookLogRepo({
      gateway: "razorpay",
      eventType: "payment.signature_verification",
      signatureVerified: false,
      status: "failed",
      message: `Signature verification failed for order ${orderId} / payment ${paymentId}`
    }).catch(() => {});

    throw new BadRequestError(
      "Payment signature verification failed. This transaction was not marked as paid.",
      "INVALID_PAYMENT_SIGNATURE"
    );
  }

  const { paymentOrders, payments, subscriptions, coupons } = await getCollections();
  const now = new Date();

  const existingPayment = (await payments.findOne({ transactionId: paymentId })) as Record<
    string,
    unknown
  > | null;

  const orderDoc = (await paymentOrders.findOne({ razorpayOrderId: orderId })) as Record<
    string,
    unknown
  > | null;

  if (existingPayment) {
    const paymentItem = docToPaymentItem(existingPayment);
    const existingSubDoc = (await subscriptions.findOne({
      userId: paymentItem.userId
    })) as Record<string, unknown> | null;
    return {
      verified: true,
      alreadyVerified: true,
      order_id: orderId,
      payment_id: paymentId,
      payment: paymentItem,
      ...(existingSubDoc ? { subscription: docToSubscriptionItem(existingSubDoc) } : {})
    };
  }

  // Resolve customer identity (authenticated session -> order email -> registered DB lookup -> guest)
  let resolvedEmail = (
    authUser?.email ||
    (typeof orderDoc?.customerEmail === "string" ? orderDoc.customerEmail : "") ||
    ""
  )
    .trim()
    .toLowerCase();
  let resolvedUserId =
    authUser?.userId || (typeof orderDoc?.userId === "string" ? orderDoc.userId : "") || "";
  let resolvedName =
    authUser?.fullName || (typeof orderDoc?.customerName === "string" ? orderDoc.customerName : "") || "";

  if (resolvedEmail && !resolvedUserId) {
    const matchedUser = await findUserByEmail(resolvedEmail);
    if (matchedUser) {
      resolvedUserId = String(matchedUser._id);
      resolvedName = matchedUser.fullName || resolvedName;
      resolvedEmail = matchedUser.email;
    }
  }

  const customerEmail = resolvedEmail || "guest@quickround.ai";
  const customerUserId = resolvedUserId || customerEmail;
  const customerName = resolvedName || (resolvedEmail ? resolvedEmail.split("@")[0] : "Quick Round Customer");

  const planId = typeof orderDoc?.planId === "string" ? orderDoc.planId : "custom";
  const planName = typeof orderDoc?.planName === "string" ? orderDoc.planName : "Quick Round AI Plan";
  const billingCycle: BillingCycle = orderDoc?.billingCycle === "yearly" ? "yearly" : "monthly";
  const months = Math.max(1, Number(orderDoc?.months ?? (billingCycle === "yearly" ? 12 : 1)));
  const amountInr = Number(orderDoc?.amountInr ?? 0);
  const amountUsd = Math.round((amountInr / ILLUSTRATIVE_USD_TO_INR_RATE) * 100) / 100;
  const couponCode = typeof orderDoc?.couponCode === "string" ? orderDoc.couponCode : "";
  const discountInr = Number(orderDoc?.discountInr ?? 0);

  if (orderDoc) {
    await paymentOrders.updateOne(
      { razorpayOrderId: orderId },
      {
        $set: {
          status: "paid",
          razorpayPaymentId: paymentId,
          verifiedAt: now,
          updatedAt: now
        }
      }
    );
  }

  if (couponCode) {
    const couponDoc = (await coupons.findOne({ code: couponCode })) as Record<string, unknown> | null;
    if (couponDoc) {
      await coupons.updateOne(
        { code: couponCode },
        { $set: { usedCount: Number(couponDoc.usedCount ?? 0) + 1, updatedAt: now } }
      );
    }
  }

  const invoiceNo = `INV-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;

  const paymentDoc = {
    transactionId: paymentId,
    razorpayOrderId: orderId,
    invoiceNumber: invoiceNo,
    userId: customerUserId,
    userEmail: customerEmail,
    userName: customerName,
    planId,
    planName,
    billingCycle,
    amountInr,
    amountUsd,
    ...(couponCode ? { couponCode } : {}),
    ...(discountInr > 0 ? { discountInr } : {}),
    gateway: "razorpay",
    status: "succeeded",
    refundedAt: null,
    createdAt: now
  };

  const payRes = await payments.insertOne(paymentDoc);
  const payment = docToPaymentItem({ ...paymentDoc, _id: payRes.insertedId });

  let subscription: SubscriptionRecordItem | undefined;
  if (planId && planId !== "custom") {
    const periodDays = billingCycle === "yearly" ? 365 : months * 30;
    const periodEnd = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);
    const existingSub = (await subscriptions.findOne({ userId: customerUserId })) as Record<
      string,
      unknown
    > | null;

    if (existingSub) {
      await subscriptions.updateOne(
        { _id: existingSub._id },
        {
          $set: {
            userEmail: customerEmail,
            userName: customerName,
            planId,
            planName,
            billingCycle,
            amountInr,
            amountUsd,
            status: "active",
            autoRenew: true,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
            updatedAt: now
          }
        }
      );
      const updatedSub = (await subscriptions.findOne({ _id: existingSub._id })) as Record<
        string,
        unknown
      >;
      subscription = docToSubscriptionItem(updatedSub);
    } else {
      const subDoc = {
        userId: customerUserId,
        userEmail: customerEmail,
        userName: customerName,
        planId,
        planName,
        billingCycle,
        amountInr,
        amountUsd,
        status: "active",
        autoRenew: true,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        createdAt: now,
        updatedAt: now
      };
      const subRes = await subscriptions.insertOne(subDoc);
      subscription = docToSubscriptionItem({ ...subDoc, _id: subRes.insertedId });
    }

    await activatePaidPlanTimerRepo({
      userId: customerUserId,
      userEmail: customerEmail,
      planId,
      periodStart: now,
      periodEnd
    }).catch(() => {});
  }

  await createWebhookLogRepo({
    gateway: "razorpay",
    eventType: "payment.verified",
    signatureVerified: true,
    status: "processed",
    message: `Verified Razorpay payment ${paymentId} for order ${orderId} (${customerEmail}, ₹${amountInr})`
  }).catch(() => {});

  await logAdminActivityRepo({
    actorEmail: customerEmail,
    action: "razorpay_payment_verified",
    category: "payments",
    summary: `Razorpay payment ${paymentId} (${planName}, ₹${amountInr}) verified for ${customerEmail}`,
    targetId: payment.id
  });

  return {
    verified: true,
    order_id: orderId,
    payment_id: paymentId,
    payment,
    ...(subscription ? { subscription } : {})
  };
}

export async function activateFreeTrialService(
  input: { planId?: string; customerEmail?: string; customerName?: string },
  authUser?: AuthenticatedUser | null
): Promise<{ subscription: SubscriptionRecordItem; payment: PaymentRecordItem }> {
  await ensurePricingCardsSeeded();
  const { pricingCards, payments, subscriptions } = await getCollections();
  const targetPlanId = String(input.planId || "trial").trim();
  const rawPlan = (await pricingCards.findOne({ id: targetPlanId })) as Record<
    string,
    unknown
  > | null;
  if (!rawPlan) {
    throw new NotFoundError(`Trial plan "${targetPlanId}" was not found.`);
  }
  const plan = docToPricingPlan(rawPlan);
  if (!plan.isTrial && plan.launchInr > 0) {
    throw new BadRequestError("This plan requires paid checkout via Razorpay.");
  }

  const email = (authUser?.email || input.customerEmail || "").trim().toLowerCase();
  if (!email) {
    throw new UnauthorizedError("Please sign in or provide an email address to activate the Free Trial.");
  }

  const matchedUser = authUser ? null : await findUserByEmail(email);
  const userId = authUser?.userId || (matchedUser ? String(matchedUser._id) : email);
  const userName = authUser?.fullName || matchedUser?.fullName || input.customerName || email.split("@")[0];

  const now = new Date();
  const trialDays = Math.max(1, Number(plan.trialDays ?? 10));
  const periodEnd = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000);

  const existingSub = (await subscriptions.findOne({ userId })) as Record<string, unknown> | null;
  let subscription: SubscriptionRecordItem;
  if (existingSub) {
    await subscriptions.updateOne(
      { _id: existingSub._id },
      {
        $set: {
          planId: plan.id,
          planName: plan.name,
          billingCycle: "monthly",
          amountInr: 0,
          amountUsd: 0,
          status: "trialing",
          autoRenew: false,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          updatedAt: now
        }
      }
    );
    const updated = (await subscriptions.findOne({ _id: existingSub._id })) as Record<string, unknown>;
    subscription = docToSubscriptionItem(updated);
  } else {
    const subDoc = {
      userId,
      userEmail: email,
      userName,
      planId: plan.id,
      planName: plan.name,
      billingCycle: "monthly",
      amountInr: 0,
      amountUsd: 0,
      status: "trialing",
      autoRenew: false,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      createdAt: now,
      updatedAt: now
    };
    const subRes = await subscriptions.insertOne(subDoc);
    subscription = docToSubscriptionItem({ ...subDoc, _id: subRes.insertedId });
  }

  const txId = `trial_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`.toUpperCase();
  const invoiceNo = `TRL-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;

  const paymentDoc = {
    transactionId: txId,
    invoiceNumber: invoiceNo,
    userId,
    userEmail: email,
    userName,
    planId: plan.id,
    planName: plan.name,
    billingCycle: "monthly",
    amountInr: 0,
    amountUsd: 0,
    gateway: "manual",
    status: "succeeded",
    refundedAt: null,
    createdAt: now
  };
  const payRes = await payments.insertOne(paymentDoc);
  const payment = docToPaymentItem({ ...paymentDoc, _id: payRes.insertedId });

  return { subscription, payment };
}
