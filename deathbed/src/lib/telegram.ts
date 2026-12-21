// Telegram sale notifier. Fires a message to a bot chat when a sale is confirmed.
// Fail-open by design: a notification failure must NEVER break the payment webhook,
// so every path is wrapped and errors are logged, not thrown.

type SaleNotice = {
  orderId: string;
  productName: string;
  amount: string;        // fiat total, e.g. "12.00"
  currency: string;      // e.g. "USD"
  payCurrency?: string | null;   // coin, e.g. "usdttrc20"
  payAmount?: string | null;     // crypto amount actually paid
  fulfillment?: string | null;   // "fulfilled" | "processing" | ...
  couponCode?: string | null;
};

// HTML parse_mode is used; escape the five chars Telegram treats as markup.
function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function buildMessage(s: SaleNotice): string {
  const lines = [
    "🛒 <b>New sale</b>",
    `<b>Item:</b> ${esc(s.productName)}`,
    `<b>Total:</b> ${esc(s.amount)} ${esc(s.currency)}`,
  ];
  if (s.payAmount || s.payCurrency) {
    lines.push(`<b>Paid:</b> ${esc(s.payAmount ?? "?")} ${esc((s.payCurrency ?? "").toUpperCase())}`);
  }
  if (s.couponCode) lines.push(`<b>Coupon:</b> ${esc(s.couponCode)}`);
  if (s.fulfillment) lines.push(`<b>Fulfillment:</b> ${esc(s.fulfillment)}`);
  lines.push(`<b>Order:</b> <code>${esc(s.orderId)}</code>`);
  return lines.join("\n");
}

// Recipients: TELEGRAM_CHAT_ID may be a single id or a comma-separated list, so
// the owner plus any employees all receive the same notification. Add/remove a
// chat id (each person DMs the bot once to obtain theirs) to manage access.
function chatIds(): string[] {
  return (process.env.TELEGRAM_CHAT_ID ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
}

async function sendTo(token: string, chatId: string, text: string): Promise<boolean> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
      // don't let a hung Telegram request wedge the webhook
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error(`telegram: sendMessage to ${chatId} failed ${res.status} ${await res.text().catch(() => "")}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`telegram: sale notification error for ${chatId}`, err);
    return false;
  }
}

/**
 * Send a sale notification to every configured Telegram recipient. Resolves to
 * true if at least one send succeeded. Never throws. No-ops (returns false) if
 * the bot token / chat id(s) aren't configured. One recipient failing does not
 * stop the others.
 */
export async function notifySale(sale: SaleNotice): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const ids = chatIds();
  if (!token || ids.length === 0) {
    console.warn("telegram: TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID not set — skipping sale notification");
    return false;
  }
  const text = buildMessage(sale);
  const results = await Promise.all(ids.map((id) => sendTo(token, id, text)));
  return results.some(Boolean);
}
