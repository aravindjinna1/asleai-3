import {
  calculateCouponDiscountInr,
  formatInr,
  formatUsd
} from "../../shared/pricing";
import type { PaymentRecordItem } from "../../shared/admin";
import {
  findActiveCouponByCodeRepo,
  getProductConfigRepo,
  listCouponsRepo,
  listPricingCardsRepo
} from "../db/admin.repo";
import { liveStorefrontHub, type LiveStorefrontPayload } from "./realtime-events.service";

export async function getPublicStorefrontPayload(): Promise<LiveStorefrontPayload> {
  const [cards, activeCoupons, config] = await Promise.all([
    listPricingCardsRepo(true),
    listCouponsRepo(true),
    getProductConfigRepo()
  ]);

  return {
    cards,
    coupons: activeCoupons.map((c) => ({
      code: c.code,
      description: c.description,
      discountType: c.discountType,
      discountValue: c.discountValue,
      applicablePlanIds: c.applicablePlanIds,
      expiresAt: c.expiresAt
    })),
    config,
    updatedAt: new Date().toISOString()
  };
}

export async function broadcastStorefrontUpdate(
  eventType: "pricing_update" | "config_update" = "pricing_update"
): Promise<LiveStorefrontPayload> {
  const payload = await getPublicStorefrontPayload();
  liveStorefrontHub.emit(eventType, payload);
  return payload;
}

export async function validateCouponService(input: {
  code: string;
  planId: string;
  subtotalInr: number;
}) {
  const coupon = await findActiveCouponByCodeRepo(input.code, input.planId);
  if (!coupon) {
    return {
      valid: false as const,
      error: "Coupon code is invalid, expired, or not applicable to this plan."
    };
  }
  const discountInr = calculateCouponDiscountInr(input.subtotalInr, coupon);
  const finalInr = Math.max(0, Math.round(input.subtotalInr - discountInr));
  return {
    valid: true as const,
    coupon: {
      code: coupon.code,
      description: coupon.description,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue
    },
    discountInr,
    finalInr
  };
}

function escapeHtml(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function generateInvoiceHtml(payment: PaymentRecordItem): string {
  const issuedDate = new Date(payment.createdAt || Date.now()).toLocaleDateString("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Invoice ${escapeHtml(payment.invoiceNumber)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 32px; }
    .sheet { max-width: 720px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 36px; }
    .row { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; }
    h1 { font-size: 22px; margin: 0 0 4px; }
    .muted { color: #64748b; font-size: 13px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    table { width: 100%; border-collapse: collapse; margin-top: 28px; }
    th, td { text-align: left; padding: 12px 8px; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
    th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; }
    .right { text-align: right; }
    .total { font-size: 18px; font-weight: 700; }
    .status { display: inline-block; padding: 4px 10px; border-radius: 6px; font-size: 12px; font-weight: 600; background: #f1f5f9; text-transform: uppercase; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="row">
      <div>
        <h1>Quick Round AI</h1>
        <div class="muted">Tax &amp; Billing Receipt</div>
      </div>
      <div style="text-align:right">
        <div class="mono" style="font-weight:700">${escapeHtml(payment.invoiceNumber)}</div>
        <div class="muted">Issued: ${escapeHtml(issuedDate)}</div>
        <div class="muted mono">TX: ${escapeHtml(payment.transactionId)}</div>
      </div>
    </div>

    <div class="row" style="margin-top:28px; padding-top:20px; border-top:1px solid #e2e8f0;">
      <div>
        <div class="muted" style="text-transform:uppercase; font-size:11px; font-weight:600;">Billed To</div>
        <div style="font-weight:600; margin-top:4px;">${escapeHtml(payment.userName)}</div>
        <div class="muted">${escapeHtml(payment.userEmail)}</div>
      </div>
      <div style="text-align:right">
        <div class="muted" style="text-transform:uppercase; font-size:11px; font-weight:600;">Payment Status</div>
        <div style="margin-top:6px;"><span class="status">${escapeHtml(payment.status)}</span></div>
        <div class="muted" style="margin-top:4px;">Gateway: ${escapeHtml(payment.gateway.toUpperCase())}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th>Billing Cycle</th>
          <th class="right">Amount (INR)</th>
          <th class="right">USD Approx.</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Quick Round AI — ${escapeHtml(payment.planName)}</td>
          <td>${escapeHtml(payment.billingCycle)}</td>
          <td class="right mono">${escapeHtml(formatInr(payment.amountInr))}</td>
          <td class="right mono">${escapeHtml(formatUsd(payment.amountUsd))}</td>
        </tr>
        ${
          payment.couponCode
            ? `<tr>
                <td colspan="2" class="muted">Coupon Applied: <span class="mono">${escapeHtml(payment.couponCode)}</span></td>
                <td class="right muted" colspan="2">Included in total</td>
              </tr>`
            : ""
        }
        <tr>
          <td colspan="2" class="total">Total</td>
          <td class="right total mono">${escapeHtml(formatInr(payment.amountInr))}</td>
          <td class="right muted mono">${escapeHtml(formatUsd(payment.amountUsd))}</td>
        </tr>
      </tbody>
    </table>

    <p class="muted" style="margin-top:28px;">
      This invoice was generated electronically by Quick Round AI Billing Console.
    </p>
  </div>
</body>
</html>`;
}
