export const PLANS = {
  free: {
    id: "free" as const,
    name: "Free",
    priceMonthly: 0,
    messageLimit: 50,
    sourceLimit: 5,
    whiteLabel: false,
    description: "Everything you need to ground your first personal AI assistant.",
    features: [
      "50 AI messages per month",
      "Up to 5 knowledge sources",
      "Custom system prompt per chat",
      "Shareable iframe embed widget",
      "Source citation badges",
    ],
  },
  pro: {
    id: "pro" as const,
    name: "Pro",
    priceMonthly: 19,
    messageLimit: 2000,
    sourceLimit: null as number | null, // unlimited
    whiteLabel: true,
    description: "Built for creators, founders, and teams embedding AI everywhere.",
    features: [
      "2,000 AI messages per month",
      "Unlimited documents & URLs",
      "Custom system prompts & library",
      "White-label embed widget (no branding)",
      "Priority vector indexing & support",
    ],
  },
} as const;

export const DEFAULT_SYSTEM_PROMPT =
  "You are a helpful AI assistant grounded in the user's personal ContextVault knowledge base. Cite your sources clearly using [Source Title] when drawing on retrieved context. If the retrieved context does not contain the answer, acknowledge that transparently.";

export const FREE_SOURCE_LIMIT = 5;
export const PRO_MESSAGE_LIMIT = 2000;
export const FREE_MESSAGE_LIMIT = 50;
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB
export const MAX_URL_BYTES = 2 * 1024 * 1024; // 2 MB
