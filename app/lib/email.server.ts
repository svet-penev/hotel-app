import { env } from "cloudflare:workers";
import { config } from "./config.server";

export interface Email {
  to: string;
  subject: string;
  /** Plain-text lines; blank string = paragraph break */
  lines: string[];
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Send a transactional email through Resend. Never throws: a failed email
 * must not undo a booking or make Stripe retry a webhook.
 * Without an API key (local dev) the email is printed to the console.
 */
export async function sendEmail(email: Email): Promise<boolean> {
  if (!email.to) return false;
  const text = email.lines.join("\n");

  if (!env.RESEND_API_KEY) {
    console.log(`[email] to=${email.to} subject=${email.subject}\n${text}`);
    return true;
  }

  const html = email.lines
    .map((line) =>
      line === ""
        ? "<br>"
        : `<p style="margin:0 0 4px">${escapeHtml(line).replace(
            /(https?:\/\/\S+)/g,
            '<a href="$1">$1</a>',
          )}</p>`,
    )
    .join("");

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: config.emailFrom,
        to: [email.to],
        subject: email.subject,
        text,
        html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.error(`[email] Resend ${response.status}: ${await response.text()}`);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[email] send failed", error);
    return false;
  }
}
