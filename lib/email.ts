import "server-only";

const DEFAULT_FROM = "Meeting AI <onboarding@resend.dev>";

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.NOTIFY_EMAIL);

export async function sendEmail({ subject, text, idempotencyKey }: { subject: string; text: string; idempotencyKey: string }) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({
      from: process.env.NOTIFY_FROM || DEFAULT_FROM,
      to: process.env.NOTIFY_EMAIL!.split(",").map((s) => s.trim()),
      subject,
      text,
    }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
}
