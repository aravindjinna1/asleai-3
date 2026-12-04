import type { Request, Response } from "express";
import {
  getUserUsageTimerStateRepo,
  pauseUserUsageTimerRepo,
  resumeUserUsageTimerRepo,
  tickUserUsageTimerRepo
} from "../db/usage-timer.repo";
import { AppError } from "../utils/errors";

export async function getUsageTimerController(req: Request, res: Response): Promise<void> {
  const timer = await getUserUsageTimerStateRepo(req.user!.userId);
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, timer });
}

export async function tickUsageTimerController(req: Request, res: Response): Promise<void> {
  const { deltaSeconds } = req.body as { deltaSeconds: number };
  const result = await tickUserUsageTimerRepo(req.user!.userId, deltaSeconds);

  if (result.blockedReason === "paused") {
    throw new AppError(
      "Your free usage countdown is currently paused.",
      423,
      "USAGE_TIMER_PAUSED"
    );
  }

  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    timer: result.state,
    appliedSeconds: result.appliedSeconds,
    blockedReason: result.blockedReason
  });
}

export async function pauseUsageTimerController(req: Request, res: Response): Promise<void> {
  const { pendingDeltaSeconds } = (req.body || {}) as { pendingDeltaSeconds?: number };
  const timer = await pauseUserUsageTimerRepo(
    req.user!.userId,
    Number(pendingDeltaSeconds || 0)
  );
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    timer,
    message:
      timer.pausesRemaining > 0
        ? `Countdown paused. You have ${timer.pausesRemaining} of ${timer.maxPauses} pauses left.`
        : "Countdown paused. This was your final free pause."
  });
}

export async function resumeUsageTimerController(req: Request, res: Response): Promise<void> {
  const timer = await resumeUserUsageTimerRepo(req.user!.userId);
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    timer,
    message: "Countdown resumed."
  });
}
