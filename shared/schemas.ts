import { z } from "zod";

export const providerIdSchema = z.enum([
  "gemini",
  "deepai",
  "chatgpt",
  "deepseek",
  "perplexity",
  "duckai",
  "claude"
]);

export const browserIdSchema = z.enum([
  "chrome",
  "edge",
  "firefox",
  "safari",
  "opera",
  "brave",
  "camoufox",
  "tilion"
]);

export const answerStyleSchema = z.enum([
  "deep_technical",
  "quick_spoken",
  "coding_dsa",
  "system_design",
  "behavioral_star"
]);

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters.").max(100),
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(7, "Password must be more than 6 characters (minimum 7 characters).").max(128),
  rememberMe: z.boolean().optional()
});

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Please enter your password."),
  rememberMe: z.boolean().optional()
});

export const googleAuthSchema = z.object({
  idToken: z.string().trim().min(20, "Missing or invalid Google authentication token.").max(10000),
  rememberMe: z.boolean().optional()
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.")
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(1, "Missing or invalid reset token."),
    password: z.string().min(7, "Password must be more than 6 characters (minimum 7 characters).").max(128),
    confirmPassword: z.string().min(7, "Confirm Password is required.")
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Password and Confirm Password do not match.",
    path: ["confirmPassword"]
  });

export const createChatSchema = z.object({
  title: z.string().trim().max(120).optional(),
  provider: z.string().trim().max(32).optional()
});

export const renameChatSchema = z.object({
  title: z.string().trim().min(1, "Chat title is required.").max(120)
});

export const createBookmarkSchema = z.object({
  chatId: z.string().trim().nullable().optional(),
  question: z.string().max(3000).optional(),
  answer: z.string().max(12000).optional(),
  provider: z.string().max(40).optional(),
  answerStyle: z.string().max(40).optional(),
  topic: z.string().max(80).optional(),
  notes: z.string().max(1000).optional()
});

export const settingsUpdateSchema = z
  .object({
    apiKeys: z.record(z.string(), z.string()).optional(),
    geminiKey: z.string().optional(),
    deepaiKey: z.string().optional(),
    chatgptKey: z.string().optional(),
    deepseekKey: z.string().optional(),
    perplexityKey: z.string().optional(),
    duckaiKey: z.string().optional(),
    claudeKey: z.string().optional(),
    templateSettings: z
      .object({
        role: z.string().max(120).optional(),
        experience: z.string().max(80).optional(),
        techStack: z.string().max(400).optional(),
        companyName: z.string().max(120).optional(),
        keyDetails: z.string().max(1500).optional(),
        resumeText: z.string().max(10000).optional(),
        jobDescription: z.string().max(6000).optional(),
        customTemplate: z.string().max(6000).optional(),
        answerStyle: answerStyleSchema.optional(),
        preferredBrowser: browserIdSchema.optional(),
        interviewMode: z.boolean().optional(),
        autoSendOnSilence: z.boolean().optional(),
        contextWindowEnabled: z.boolean().optional(),
        teleprompterMode: z.boolean().optional(),
        autoFallbackEnabled: z.boolean().optional(),
        regionSelectBeforeOcr: z.boolean().optional(),
        compactMode: z.boolean().optional()
      })
      .optional(),
    role: z.string().max(120).optional(),
    experience: z.string().max(80).optional(),
    techStack: z.string().max(400).optional(),
    companyName: z.string().max(120).optional(),
    keyDetails: z.string().max(1500).optional(),
    resumeText: z.string().max(10000).optional(),
    jobDescription: z.string().max(6000).optional(),
    customTemplate: z.string().max(6000).optional(),
    answerStyle: answerStyleSchema.optional(),
    preferredBrowser: browserIdSchema.optional(),
    interviewMode: z.boolean().optional(),
    autoSendOnSilence: z.boolean().optional(),
    contextWindowEnabled: z.boolean().optional(),
    teleprompterMode: z.boolean().optional(),
    autoFallbackEnabled: z.boolean().optional(),
    regionSelectBeforeOcr: z.boolean().optional(),
    compactMode: z.boolean().optional()
  })
  .passthrough();

export const openProviderSchema = z.object({
  provider: z.string().trim().min(1),
  browser: browserIdSchema.optional(),
  directApiMode: z.boolean().optional(),
  apiKey: z.string().optional()
});

export const prewarmBridgeSchema = z.object({
  provider: z.string().trim().min(1),
  browser: browserIdSchema.optional(),
  directApiMode: z.boolean().optional()
});

export const chatRequestSchema = z
  .object({
    message: z.string().max(32000).optional(),
    provider: z.string().trim().optional(),
    browser: browserIdSchema.optional(),
    directApiMode: z.boolean().optional(),
    interviewMode: z.boolean().optional(),
    answerStyle: z.string().optional(),
    contextWindowEnabled: z.boolean().optional(),
    teleprompterMode: z.boolean().optional(),
    autoFallbackEnabled: z.boolean().optional(),
    imageDataUrl: z.string().optional(),
    attachments: z.array(z.any()).max(8).optional(),
    customTemplate: z.string().optional(),
    interviewProfile: z.record(z.string(), z.string().optional()).optional(),
    chatId: z.string().nullable().optional(),
    apiKey: z.string().optional()
  })
  .passthrough();

export const ocrImageSchema = z.object({
  imageDataUrl: z.string().min(10, "Invalid or empty screenshot image payload."),
  silent: z.boolean().optional()
});

export const ocrCaptureSchema = z.object({
  mode: z.enum(["active-tab", "url"]).optional(),
  url: z.string().optional()
});

export const contactCategorySchema = z.enum([
  "audio_setup",
  "stealth_ocr",
  "billing_plans",
  "account_access",
  "bug_report",
  "general_inquiry"
]);

export const contactPrioritySchema = z.enum([
  "standard",
  "upcoming_interview",
  "urgent_today"
]);

export const createContactSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Please enter your name (at least 2 characters).")
    .max(100, "Name cannot exceed 100 characters."),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address so we can reply.")
    .max(160, "Email cannot exceed 160 characters."),
  category: contactCategorySchema,
  priority: contactPrioritySchema,
  subject: z
    .string()
    .trim()
    .min(3, "Please add a short subject (at least 3 characters).")
    .max(160, "Subject cannot exceed 160 characters."),
  message: z
    .string()
    .trim()
    .min(10, "Please describe your question or issue (at least 10 characters).")
    .max(4000, "Message cannot exceed 4000 characters."),
  pageSource: z.string().trim().max(120).optional()
});

export const homeAssistantMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string().trim().min(1, "Message text is required.").max(3000, "Message is too long.")
});

export const homeAssistantPrewarmSchema = z.object({
  sessionId: z.string().trim().min(1).max(120).optional()
});

export const homeAssistantChatSchema = z
  .object({
    sessionId: z.string().trim().min(1).max(120).optional(),
    messages: z
      .array(homeAssistantMessageSchema)
      .min(1, "Please enter a question to ask QuickRound AI Assistant.")
      .max(16, "Conversation history limit reached.")
  })
  .refine((data) => data.messages[data.messages.length - 1]?.role === "user", {
    message: "The latest message must be from the visitor.",
    path: ["messages"]
  });

export const adminPricingCardInputSchema = z.object({
  id: z
    .string()
    .trim()
    .min(2, "Plan slug ID must be at least 2 characters.")
    .max(40)
    .regex(/^[a-z0-9_-]+$/, "Plan ID can only contain lowercase letters, numbers, hyphens, and underscores.")
    .optional(),
  name: z.string().trim().min(2, "Plan name is required.").max(60),
  tagline: z.string().trim().min(4, "Tagline is required.").max(240),
  tierHighlight: z.string().trim().max(60).optional().default(""),
  isTrial: z.boolean().optional().default(false),
  trialDurationLabel: z.string().trim().max(80).optional().default(""),
  trialValidityLabel: z.string().trim().max(80).optional().default(""),
  trialDays: z.number().min(0).max(365).optional().default(0),
  regularUsd: z.number().min(0).max(100000),
  regularInr: z.number().min(0).max(10000000),
  launchInr: z.number().min(0).max(10000000),
  yearlyInr: z.number().min(0).max(100000000).optional(),
  yearlyUsd: z.number().min(0).max(1000000).optional(),
  listenQuota: z.string().trim().min(2, "Audio Listen quota label is required.").max(120),
  ocrQuota: z.string().trim().min(2, "Screen OCR quota label is required.").max(120),
  listenHoursLimit: z.number().min(0).max(10000).optional().default(10),
  ocrLimit: z.number().min(0).max(100000).optional().default(50),
  features: z.array(z.string().trim().min(1).max(180)).min(1, "Add at least one plan feature.").max(12),
  ctaLabel: z.string().trim().min(2, "CTA button label is required.").max(60),
  discountPercent: z.number().min(0).max(95).optional().default(0),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).max(1000).optional().default(10)
});

export const adminPricingCardUpdateSchema = adminPricingCardInputSchema.partial();

export const adminCouponInputSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, "Coupon code must be at least 3 characters.")
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, "Coupon code can only use letters, numbers, hyphens, and underscores."),
  description: z.string().trim().max(200).optional().default(""),
  discountType: z.enum(["percent", "flat_inr"]),
  discountValue: z.number().positive("Discount value must be greater than 0.").max(500000),
  applicablePlanIds: z.array(z.string().trim().min(1)).max(20).optional().default([]),
  maxUses: z.number().int().min(0).max(1000000).optional().default(0),
  expiresAt: z.string().nullable().optional(),
  isActive: z.boolean().optional().default(true)
});

export const adminCouponUpdateSchema = adminCouponInputSchema.partial();

export const adminUserStatusSchema = z.object({
  status: z.enum(["active", "suspended"]),
  reason: z.string().trim().max(300).optional().default("")
});

export const adminUserRoleSchema = z.object({
  role: z.enum(["user", "beta_tester", "vip", "moderator"])
});

export const adminUserBetaSchema = z.object({
  betaFeatures: z.array(z.string().trim().min(1).max(60)).max(20)
});

export const adminCreatePaymentSchema = z.object({
  userEmail: z.string().trim().email("Valid customer email is required."),
  planId: z.string().trim().min(1, "Plan ID is required."),
  billingCycle: z.enum(["monthly", "yearly"]).default("monthly"),
  amountInr: z.number().min(0).max(10000000),
  gateway: z.enum(["razorpay", "stripe", "manual"]).default("razorpay"),
  status: z.enum(["succeeded", "failed", "pending"]).default("succeeded"),
  couponCode: z.string().trim().max(32).optional().default(""),
  failureReason: z.string().trim().max(240).optional().default("")
});

export const adminRefundSchema = z.object({
  reason: z.string().trim().min(2, "Please provide a refund reason.").max(300)
});

export const adminSubscriptionUpdateSchema = z.object({
  action: z.enum([
    "renew_month",
    "renew_year",
    "extend_days",
    "cancel",
    "reactivate",
    "expire",
    "set_status",
    "toggle_auto_renew",
    "change_plan"
  ]),
  planId: z.string().trim().optional(),
  autoRenew: z.boolean().optional(),
  days: z.number().int().min(1).max(3650).optional(),
  status: z.enum(["active", "trialing", "past_due", "cancelled", "expired"]).optional()
});

export const adminCreateSubscriptionSchema = z.object({
  userEmail: z.string().trim().email("Valid customer email is required."),
  planId: z.string().trim().min(1, "Plan ID is required."),
  billingCycle: z.enum(["monthly", "yearly"]).default("monthly"),
  status: z.enum(["active", "trialing", "past_due", "cancelled", "expired"]).default("active"),
  durationDays: z.number().int().min(1).max(3650).optional(),
  autoRenew: z.boolean().optional().default(true)
});

export const desktopReleaseSchema = z.object({
  version: z
    .string()
    .trim()
    .regex(/^v?\d+\.\d+\.\d+(-[A-Za-z0-9.-]+)?$/, "Use semantic version format like 1.2.0"),
  title: z.string().trim().min(2, "Release title is required.").max(120),
  channel: z.enum(["stable", "beta"]).default("stable"),
  platforms: z
    .array(z.enum(["windows", "macos", "linux"]))
    .min(1, "Select at least one target platform.")
    .max(3)
    .default(["windows", "macos", "linux"]),
  releaseNotes: z.string().trim().min(4, "Add release notes describing what changed.").max(8000),
  downloadUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || /^https?:\/\//i.test(v) || v.startsWith("/"), "Download URL must start with https://, http://, or /.")
    .optional()
    .default(""),
  checksumSha256: z.string().trim().max(128).optional().default(""),
  isLatest: z.boolean().optional().default(false),
  mandatory: z.boolean().optional().default(false),
  minSupportedVersion: z
    .string()
    .trim()
    .refine(
      (v) => !v || /^v?\d+\.\d+\.\d+(-[A-Za-z0-9.-]+)?$/.test(v),
      "Minimum supported version must look like 1.0.0"
    )
    .optional()
    .default(""),
  isActive: z.boolean().optional().default(true)
});

export const desktopReleaseUpdateSchema = desktopReleaseSchema.partial();

export const adminProductConfigUpdateSchema = z.object({
  features: z
    .object({
      audioListenEnabled: z.boolean().optional(),
      outsideMicEnabled: z.boolean().optional(),
      screenOcrEnabled: z.boolean().optional(),
      browserBridgeEnabled: z.boolean().optional(),
      homeAssistantEnabled: z.boolean().optional(),
      googleOAuthEnabled: z.boolean().optional(),
      publicRegistrationEnabled: z.boolean().optional()
    })
    .optional(),
  limits: z
    .object({
      defaultTrialHours: z.number().min(0.25).max(100).optional(),
      defaultTrialDays: z.number().int().min(1).max(365).optional(),
      maxAttachmentsPerMessage: z.number().int().min(1).max(20).optional(),
      maxChatsPerUser: z.number().int().min(5).max(5000).optional(),
      freeDailyOcrLimit: z.number().int().min(1).max(10000).optional()
    })
    .optional(),
  maintenance: z
    .object({
      enabled: z.boolean().optional(),
      message: z.string().trim().max(400).optional()
    })
    .optional(),
  announcement: z
    .object({
      enabled: z.boolean().optional(),
      text: z.string().trim().max(400).optional(),
      tone: z.enum(["info", "promo", "warning"]).optional()
    })
    .optional(),
  defaults: z
    .object({
      defaultProvider: z.string().trim().max(40).optional(),
      defaultAnswerStyle: z.string().trim().max(40).optional(),
      defaultPreferredBrowser: z.string().trim().max(40).optional(),
      defaultAutoSendOnSilence: z.boolean().optional()
    })
    .optional(),
  enabledGlobalBetaFeatures: z.array(z.string().trim().min(1).max(60)).max(20).optional()
});

export const validateCouponSchema = z.object({
  code: z.string().trim().min(1, "Enter a coupon code.").max(32),
  planId: z.string().trim().min(1),
  subtotalInr: z.number().min(0).max(100000000)
});

export const createOrderSchema = z
  .object({
    planId: z.string().trim().min(1).max(60).optional(),
    billingCycle: z.enum(["monthly", "yearly"]).optional(),
    months: z.number().int().min(1).max(24).optional(),
    couponCode: z.string().trim().max(32).optional(),
    customerEmail: z
      .string()
      .trim()
      .email("Please enter a valid email address.")
      .max(160)
      .optional()
      .or(z.literal("")),
    customerName: z.string().trim().max(120).optional(),
    amount: z.number().optional(),
    currency: z.string().trim().min(3).max(6).optional(),
    receipt: z.string().trim().max(40).optional()
  })
  .refine((data) => Boolean(data.planId) || typeof data.amount === "number", {
    message: "Either planId or amount (in paise) is required."
  });

export const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().trim().min(1, "razorpay_order_id is required.").max(120),
  razorpay_payment_id: z.string().trim().min(1, "razorpay_payment_id is required.").max(120),
  razorpay_signature: z.string().trim().min(1, "razorpay_signature is required.").max(256)
});

export const activateTrialSchema = z.object({
  planId: z.string().trim().min(1).max(60).default("trial"),
  customerEmail: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .max(160)
    .optional()
    .or(z.literal("")),
  customerName: z.string().trim().max(120).optional()
});

export const updateProfileAccountSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters.").max(100)
});

export const changeProfilePasswordSchema = z
  .object({
    currentPassword: z.string().max(128).optional().default(""),
    newPassword: z
      .string()
      .min(7, "New password must be at least 7 characters.")
      .max(128),
    confirmPassword: z.string().min(7, "Confirm password is required.").max(128)
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "New password and confirmation do not match.",
    path: ["confirmPassword"]
  });

export const updateProfileSubscriptionSchema = z.object({
  autoRenew: z.boolean()
});

export const usageTimerTickSchema = z.object({
  deltaSeconds: z.number().int().min(1).max(180)
});

export const usageTimerPauseSchema = z.object({
  pendingDeltaSeconds: z.number().int().min(0).max(180).optional()
});

export const createReviewSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Please enter your name (at least 2 characters).")
    .max(80, "Name cannot exceed 80 characters."),
  city: z
    .string()
    .trim()
    .min(2, "Please enter your city or address (at least 2 characters).")
    .max(80, "City / Address cannot exceed 80 characters."),
  country: z
    .string()
    .trim()
    .min(2, "Please enter your country.")
    .max(60, "Country cannot exceed 60 characters."),
  company: z
    .string()
    .trim()
    .min(1, "Please enter the company name.")
    .max(80, "Company name cannot exceed 80 characters."),
  role: z
    .string()
    .trim()
    .min(2, "Please enter your role or position.")
    .max(100, "Role cannot exceed 100 characters."),
  track: z.enum(["product", "consulting"]),
  roundsCleared: z
    .string()
    .trim()
    .max(240, "Rounds covered cannot exceed 240 characters.")
    .optional()
    .default(""),
  workflowUsed: z
    .string()
    .trim()
    .max(200, "Workflow used cannot exceed 200 characters.")
    .optional()
    .default(""),
  breakthrough: z
    .string()
    .trim()
    .max(320, "Key breakthrough cannot exceed 320 characters.")
    .optional()
    .default(""),
  shortQuote: z
    .string()
    .trim()
    .max(280, "Summary quote cannot exceed 280 characters.")
    .optional()
    .default(""),
  description: z
    .string()
    .trim()
    .min(15, "Please share at least 15 characters describing your interview experience.")
    .max(2000, "Description cannot exceed 2000 characters.")
});

export const adminReviewStatusSchema = z.object({
  status: z.enum(["pending", "approved", "rejected"])
});

