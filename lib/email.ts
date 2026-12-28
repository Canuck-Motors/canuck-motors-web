import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";
import MailComposer from "nodemailer/lib/mail-composer";
import { ImapFlow } from "imapflow";
import { readFile } from "node:fs/promises";
import path from "node:path";

export type Department = "orders" | "shipping" | "delivery" | "payment" | "returns";

export function emailDepartment(event: string, status: unknown): Department {
  const state = typeof status === "string" ? status.toLowerCase() : "";
  if (event === "return_instructions") return "returns";
  if (event === "exchange_payment_required" || /^(payment_|refund_)/.test(event)) return "payment";
  if (event === "return_update" && !state.startsWith("refund")) return "returns";
  if (event.startsWith("delivery_")) return "delivery";
  if (/^(shipping_|shipment_)/.test(event)) return "shipping";
  if (/^(refund|payment_|partially_refunded$|paid$)/.test(state)) return "payment";
  if (/^(delivery_|out_for_delivery$|delivered$|returned_to_sender$)/.test(state)) return "delivery";
  if (/^(shipping_|shipment_|ready_to_ship$|shipped$|partially_shipped$|in_transit$|tracking_updated$)/.test(state)) return "shipping";
  return "orders";
}

type EmailMessage = {
  department: Department;
  authentication?: boolean;
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: Array<{
    filename: string;
    content: Buffer;
    contentType: string;
  }>;
};

const mailboxSenders = {
  orders: ["Orders", "orders@canuckmotors.ca"],
  shipping: ["Shipping", "shipped@canuckmotors.ca"],
  delivery: ["Delivery", "delivery@canuckmotors.ca"],
  payment: ["Payments", "payment@canuckmotors.ca"],
  returns: ["Returns", "returns@canuckmotors.ca"],
} as const;

function settings(department: Department) {
  const key = department.toUpperCase();
  const mailboxPassword = process.env[`MYMAILCHEAP_${key}_PASS`];
  if (mailboxPassword) {
    const [label, user] = mailboxSenders[department];
    return {
      from: `Canuck Motors ${label} <${user}>`,
      options: {
        host: "mail21.mymailcheap.com",
        port: 587,
        secure: false,
        requireTLS: true,
        auth: { user, pass: mailboxPassword },
      },
    };
  }

  // Preserve the existing sender for departments awaiting setup.
  const user = process.env[`SMTP_${key}_USER`]?.trim();
  const pass = process.env[`SMTP_${key}_PASS`];
  const from = process.env[`EMAIL_${key}_FROM`]?.trim();
  // A partial override must never mix credentials from two accounts.
  if ((user || pass) && !(user && pass && from)) {
    throw new Error(`Configure SMTP_${key}_USER, SMTP_${key}_PASS and EMAIL_${key}_FROM together.`);
  }
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const username = user || process.env.SMTP_USER;
  const password = pass || process.env.SMTP_PASS;
  const sender = from || process.env.EMAIL_FROM;
  if (!host || !username || !password || !sender || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`SMTP is not configured for ${department}.`);
  }
  return {
    from: sender,
    options: {
      host, port,
      secure: process.env.SMTP_SECURE === "true" ||
        (process.env.SMTP_SECURE !== "false" && port === 465),
      auth: { user: username, pass: password },
    },
  };
}

export function isEmailConfigured(department: Department) {
  try {
    settings(department);
    return true;
  } catch {
    return false;
  }
}

export async function sendAppEmail(message: EmailMessage) {
  const { from, options } = settings(message.department);
  const transporter = nodemailer.createTransport(message.authentication
    ? { ...options, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 15000 }
    : options);

  // Attach the logo inside the email itself, so it shows even when the site address is not public
  // (localhost) and when the mail app blocks remote images. Falls back to the hosted logo.
  let html = message.html;
  let attachments: Array<Record<string, unknown>> = [...(message.attachments ?? [])];
  if (html && /\/logo\/Canuck-Motors\.png"/.test(html)) {
    try {
      const logo = await readFile(path.join(process.cwd(), "public", "logo", "Canuck-Motors.png"));
      html = html.replace(/src="[^"]*\/logo\/Canuck-Motors\.png"/, 'src="cid:cm-logo"');
      attachments = [{ filename: "canuck-motors.png", content: logo, contentType: "image/png", cid: "cm-logo", contentDisposition: "inline" }, ...attachments];
    } catch {
      /* keep the hosted logo link */
    }
  }

  const mail = {
    ...(message.authentication ? { messageId: `<${randomUUID()}@canuckmotors.ca>` } : {}),
    from,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html,
    attachments: attachments as never,
    ...(process.env.EMAIL_REPLY_TO
      ? { replyTo: process.env.EMAIL_REPLY_TO }
      : {}),
  };
  const result = await transporter.sendMail(mail);

  // Never archive login links or verification codes in a shared mailbox.
  if (message.authentication) return String(result.messageId || "");

  // SMTP does not file a copy in the mailbox's Sent folder, so put one there ourselves.
  // Best effort: a problem here must never make a sent email look like it failed.
  await saveToSent({ ...mail, messageId: result.messageId }, options.auth as { user: string; pass: string }, options.host as string).catch((e) =>
    console.error("Could not save the email to the Sent folder:", e instanceof Error ? e.message : e),
  );

  return String(result.messageId || "");
}

async function saveToSent(mail: Record<string, unknown>, auth: { user: string; pass: string }, smtpHost: string) {
  if (process.env.IMAP_SAVE_SENT === "false") return;
  const host = process.env.IMAP_HOST?.trim() || smtpHost.replace(/^smtp[.-]/i, "imap.");
  const port = Number(process.env.IMAP_PORT || 993);
  const raw = await new MailComposer(mail as never).compile().build();
  const client = new ImapFlow({
    host,
    port,
    secure: process.env.IMAP_SECURE ? process.env.IMAP_SECURE === "true" : port === 993,
    auth: { user: auth.user, pass: auth.pass },
    logger: false,
    socketTimeout: 15000,
    greetingTimeout: 10000,
    connectionTimeout: 10000,
  });
  client.on("error", () => undefined);
  await client.connect();
  try {
    let folder = process.env.IMAP_SENT_FOLDER?.trim();
    if (!folder) {
      const boxes = await client.list();
      folder = boxes.find((b) => b.specialUse === "\\Sent")?.path ?? boxes.find((b) => /^(sent|sent items|sent mail)$/i.test(b.name))?.path ?? "Sent";
    }
    await client.append(folder, raw, ["\\Seen"]);
  } finally {
    await client.logout().catch(() => undefined);
  }
}
