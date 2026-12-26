import nodemailer, { type Transporter } from "nodemailer";

export type Email = { to: string; subject: string; text: string };
export type SendEmail = (email: Email) => Promise<void>;

let transport: Transporter | null = null;

/** Sends through SMTP_URL. In development without one, prints the email instead. */
export const sendEmail: SendEmail = async (email) => {
  const url = process.env.SMTP_URL;
  if (!url) {
    // These emails can contain password reset links, so never log them in production.
    if (process.env.NODE_ENV === "production") {
      throw new Error("SMTP_URL is not set, so no email can be sent");
    }
    console.log(
      `\n--- Email (not sent: SMTP_URL is not set) ---\nTo: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n---\n`,
    );
    return;
  }
  transport ??= nodemailer.createTransport(
    { url, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 },
    { from: process.env.MAIL_FROM || "HookRelay <no-reply@localhost>" },
  );
  await transport.sendMail(email);
};
