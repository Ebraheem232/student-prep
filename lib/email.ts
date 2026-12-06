const BREVO_URL = process.env.BREVO_API_URL ?? "https://api.brevo.com/v3/smtp/email";

export class EmailConfigError extends Error {}
export class EmailSendError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

export interface SendEmailInput {
  to: string; // recipient address, always from the user's DB record
  toName: string;
  subject: string;
  html: string;
  text: string;
}

export async function sendEmail(input: SendEmailInput): Promise<void> {
  const apiKey = process.env.BREVO_API_KEY;
  const fromEmail = process.env.EMAIL_FROM;
  const fromName = process.env.EMAIL_FROM_NAME ?? "Student Workplace Prep";

  if (!apiKey || !fromEmail) {
    throw new EmailConfigError(
      "BREVO_API_KEY and EMAIL_FROM must be set in the environment",
    );
  }

  let res: Response;
  try {
    res = await fetch(BREVO_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify({
        sender: { email: fromEmail, name: fromName },
        to: [{ email: input.to, name: input.toName }],
        subject: input.subject,
        htmlContent: input.html,
        textContent: input.text,
      }),
    });
  } catch (e) {
    throw new EmailSendError(
      `Network error contacting the email provider: ${String(e).slice(0, 120)}`,
    );
  }

  if (!res.ok) {
    const body = (await res.text().catch(() => "")).slice(0, 300);
    let friendly: string;
    switch (res.status) {
      case 401:
        friendly = "Email provider rejected the API key";
        break;
      case 400:
        friendly = /sender/i.test(body)
          ? "Email sender is not verified with the provider"
          : "Email provider rejected the request";
        break;
      case 429:
        friendly = "Email provider rate limit hit, try again later";
        break;
      default:
        friendly = "Email provider error";
    }
    throw new EmailSendError(`${friendly} (status ${res.status})`, res.status);
  }
}

/** Mask an email like a***@domain.com for display. */
export function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at <= 0) return "***";
  const start = email.slice(0, Math.min(2, at));
  return `${start}***${email.slice(at)}`;
}

/** Escape user-provided text for safe inclusion in HTML. */
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
