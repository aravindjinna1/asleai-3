import type { Response } from "express";
import type { PricingPlan } from "../../shared/pricing";
import type { ProductConfigDoc } from "../../shared/admin";

export interface PublicCouponSummary {
  code: string;
  description: string;
  discountType: "percent" | "flat_inr";
  discountValue: number;
  applicablePlanIds: string[];
  expiresAt: string | null;
}

export interface LiveStorefrontPayload {
  cards: PricingPlan[];
  coupons: PublicCouponSummary[];
  config: ProductConfigDoc;
  updatedAt: string;
}

class RealtimeBroadcastHub {
  private readonly clients = new Set<Response>();

  addClient(res: Response): void {
    this.clients.add(res);
  }

  removeClient(res: Response): void {
    this.clients.delete(res);
  }

  getClientCount(): number {
    return this.clients.size;
  }

  emit(event: "snapshot" | "pricing_update" | "config_update", data: unknown): void {
    if (this.clients.size === 0) return;
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of Array.from(this.clients)) {
      try {
        if (res.writableEnded || res.destroyed) {
          this.clients.delete(res);
          continue;
        }
        res.write(payload);
        const flushable = res as unknown as { flush?: () => void };
        if (typeof flushable.flush === "function") {
          flushable.flush();
        }
      } catch {
        this.clients.delete(res);
      }
    }
  }
}

export const liveStorefrontHub = new RealtimeBroadcastHub();
