export type LaunchStatus = "AWAITING_FUNDS" | "COMMIT_CONFIRMING" | "REVEAL_BROADCAST" | "VERIFYING_RESERVE" | "ACTIVATING" | "LIVE" | "EXPIRED" | "FAILED" | "REFUNDED";

export const STATUS_COPY: Record<LaunchStatus, { short: string; tone: "btc" | "rh" | "warn" | "muted" }> = {
  AWAITING_FUNDS: { short: "Awaiting commit", tone: "btc" },
  COMMIT_CONFIRMING: { short: "Commit confirming", tone: "btc" },
  REVEAL_BROADCAST: { short: "Reveal confirming", tone: "btc" },
  VERIFYING_RESERVE: { short: "Verifying reserve", tone: "btc" },
  ACTIVATING: { short: "Activating token", tone: "rh" },
  LIVE: { short: "Live", tone: "rh" },
  EXPIRED: { short: "Expired", tone: "muted" },
  FAILED: { short: "Stopped", tone: "warn" },
  REFUNDED: { short: "Refunded", tone: "muted" },
};
