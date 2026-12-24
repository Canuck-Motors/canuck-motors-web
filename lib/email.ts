import nodemailer from "nodemailer";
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

const transports = new Map<Department, nodemailer.Transporter>();

// Orders use a separate opt-in so existing confirmations keep working.
const microsoftSenders = {
  orders: ["Orders", "orders@canuckmotors.ca"],
  shipping: ["Shipping", "shipped@canuckmotors.ca"],
  delivery: ["Delivery", "delivery@canuckmotors.ca"],
  payment: ["Payments", "payment@canuckmotors.ca"],
  returns: ["Returns", "returns@canuckmotors.ca"],
} as const;

function settings(department: Department) {
  if (process.env.M365_EMAIL_ENABLED === "true" &&
      (department !== "orders" || process.env.M365_ORDERS_ENABLED === "true")) {
    const tenant = process.env.M365_TENANT_ID?.trim();
    const client = process.env.M365_CLIENT_ID?.trim();
    const secret = process.env.M365_CLIENT_SECRET;
    if (!tenant || !/^[a-zA-Z0-9.-]+$/.test(tenant) || !client || !secret) {
      throw new Error("Microsoft 365 email configuration is incomplete.");
    }
    const [label, user] = microsoftSenders[department];
    return {
      from: `Canuck Motors ${label} <${user}>`,
      microsoft: { tenant, client, secret, user },
    };
  }
  const key = department.toUpperCase();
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

async function mailTransport(department: Department, config: ReturnType<typeof settings>) {
  if (config.microsoft) {
    const { tenant, client, secret, user } = config.microsoft;
    const response = await fetch(
      `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
      {
        method: "POST",
        body: new URLSearchParams({
          grant_type: "client_credentials",
          client_id: client,
          client_secret: secret,
          scope: "https://outlook.office365.com/.default",
        }),
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!response.ok) throw new Error(`Microsoft email authorization failed (${response.status}).`);
    const token = (await response.json()).access_token;
    if (typeof token !== "string" || !token) throw new Error("Microsoft email token missing.");
    // Never cache a transport with a short-lived bearer token.
    return nodemailer.createTransport({
      host: "smtp.office365.com", port: 587, secure: false, requireTLS: true,
      auth: { type: "OAuth2", user, accessToken: token },
    });
  }
  let transporter = transports.get(department);
  if (!transporter) {
    transporter = nodemailer.createTransport(config.options);
    transports.set(department, transporter);
  }
  return transporter;
}

export async function sendAppEmail(message: EmailMessage) {
  const config = settings(message.department);
  const { from } = config;
  const transporter = await mailTransport(message.department, config);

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

  const result = await transporter.sendMail({
    from,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html,
    attachments: attachments as never,
    ...(process.env.EMAIL_REPLY_TO
      ? { replyTo: process.env.EMAIL_REPLY_TO }
      : {}),
  });

  return String(result.messageId || "");
}
