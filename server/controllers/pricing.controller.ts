import type { Request, Response } from "express";
import { getPublicStorefrontPayload, validateCouponService } from "../services/admin.service";
import { liveStorefrontHub } from "../services/realtime-events.service";

export async function getPublicPricingController(_req: Request, res: Response): Promise<void> {
  const payload = await getPublicStorefrontPayload();
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.json({ ok: true, ...payload });
}

export async function streamPublicPricingController(req: Request, res: Response): Promise<void> {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");

  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }

  liveStorefrontHub.addClient(res);

  try {
    const initial = await getPublicStorefrontPayload();
    if (!res.writableEnded && !res.destroyed) {
      res.write(`event: snapshot\ndata: ${JSON.stringify(initial)}\n\n`);
      const flushable = res as unknown as { flush?: () => void };
      if (typeof flushable.flush === "function") flushable.flush();
    }
  } catch {
    // Client will receive next event or reconnect automatically
  }

  const heartbeat = setInterval(() => {
    if (res.writableEnded || res.destroyed) {
      clearInterval(heartbeat);
      liveStorefrontHub.removeClient(res);
      return;
    }
    res.write(`: keepalive ${Date.now()}\n\n`);
    const flushable = res as unknown as { flush?: () => void };
    if (typeof flushable.flush === "function") flushable.flush();
  }, 20_000);

  req.on("close", () => {
    clearInterval(heartbeat);
    liveStorefrontHub.removeClient(res);
  });
}

export async function validateCouponController(req: Request, res: Response): Promise<void> {
  const { code, planId, subtotalInr } = req.body as {
    code: string;
    planId: string;
    subtotalInr: number;
  };
  const result = await validateCouponService({ code, planId, subtotalInr });
  if (!result.valid) {
    res.status(404).json({ ok: false, ...result });
    return;
  }
  res.json({ ok: true, ...result });
}
