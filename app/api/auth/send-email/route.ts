import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sendAppEmail } from "@/lib/email";
import { brandedEmail } from "@/lib/email-template";

// Supabase "Send Email" auth hook. Supabase calls this URL instead of sending the sign-up,
// password-reset, etc. emails itself, so they go out through our own mailbox (branded, with a
// Message-ID that the mail relay requires). Set the hook up in Supabase: Authentication -> Auth Hooks.


type HookBody = {
  user: { email: string; new_email?: string; user_metadata?: { first_name?: string } };
  email_data: {
    token: string;
    token_hash: string;
    token_new?: string;
    token_hash_new?: string;
    redirect_to: string;
    email_action_type: string;
  };
};

// Standard Webhooks signature check (what Supabase uses): HMAC-SHA256 of "id.timestamp.body".
function verify(req: Request, body: string): boolean {
  const raw = process.env.SEND_EMAIL_HOOK_SECRET ?? "";
  const secret = raw.trim().replace(/^v1,/, "").replace(/^whsec_/, "");
  const id = req.headers.get("webhook-id");
  const ts = req.headers.get("webhook-timestamp");
  const sigHeader = req.headers.get("webhook-signature");
  if (!secret || !id || !ts || !sigHeader) return false;
  if (!/^\d+$/.test(ts) || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false; // reject old or replayed calls
  const key = Buffer.from(secret, "base64");
  if (key.length < 16) return false;
  const expected = createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest();
  return sigHeader.split(" ").some((part) => {
    const [version, sig] = part.split(",");
    if (version !== "v1" || !sig) return false;
    const got = Buffer.from(sig, "base64");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

function linkFor(d: HookBody["email_data"], tokenHash: string): string {
  // Supabase can supply the Auth API host as site_url. Only the storefront
  // serves /auth/confirm. Never let a payload redirect choose the token host.
  const site = new URL(process.env.NEXT_PUBLIC_SITE_URL?.trim() || "");
  if (site.hostname.endsWith(".supabase.co") ||
      (site.protocol !== "https:" && site.hostname !== "localhost")) {
    throw new Error("Invalid storefront URL for authentication emails");
  }
  const origin = site.origin;
  let next = "/";
  try {
    const r = new URL(d.redirect_to);
    if (r.origin === origin && !r.pathname.startsWith("//") && r.pathname !== "/auth/confirm") {
      next = `${r.pathname}${r.search}`;
    }
  } catch {
    /* use the site url */
  }
  const type = d.email_action_type === "magic_link" ? "magiclink" : d.email_action_type;
  const url = new URL("/auth/confirm", origin);
  url.searchParams.set("token_hash", tokenHash);
  url.searchParams.set("type", type);
  url.searchParams.set("next", next.startsWith("/") ? next : "/");
  return url.toString();
}

export async function POST(req: Request) {
  const body = await req.text();
  if (!verify(req, body)) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });

  let payload: HookBody;
  try {
    payload = JSON.parse(body) as HookBody;
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const { user, email_data: d } = payload;
  if (!user?.email || !d?.email_action_type ||
      (d.email_action_type === "reauthentication" ? !d.token : !d.token_hash)) {
    return NextResponse.json({ error: "Invalid email payload" }, { status: 400 });
  }
  const first = user.user_metadata?.first_name;
  const name = typeof first === "string" && first.trim() ? first.trim().slice(0, 60) : "there";

  type Mail = { to: string; subject: string; title: string; pre: string; text: string; button?: { label: string; url: string }; code?: string };
  const mails: Mail[] = [];

  switch (d.email_action_type) {
    case "signup":
      mails.push({
        to: user.email,
        subject: "Confirm your Canuck Motors account",
        title: "Confirm your email address",
        pre: "One tap to finish creating your account.",
        text: `Hi ${name}, welcome to Canuck Motors. Tap the button below to confirm your email and finish creating your account.`,
        button: { label: "Confirm email address", url: linkFor(d, d.token_hash) },
      });
      break;
    case "recovery":
      mails.push({
        to: user.email,
        subject: "Reset your Canuck Motors password",
        title: "Reset your password",
        pre: "Use this link to choose a new password.",
        text: `Hi ${name}, we received a request to reset your password. Tap the button below to choose a new one. If you didn't ask for this, you can ignore this email.`,
        button: { label: "Reset password", url: linkFor(d, d.token_hash) },
      });
      break;
    case "magiclink":
    case "magic_link":
      mails.push({
        to: user.email,
        subject: "Your Canuck Motors sign-in link",
        title: "Sign in to Canuck Motors",
        pre: "Your one-time sign-in link.",
        text: `Hi ${name}, tap the button below to sign in. The link works once and expires soon.`,
        button: { label: "Sign in", url: linkFor(d, d.token_hash) },
      });
      break;
    case "invite":
      mails.push({
        to: user.email,
        subject: "You're invited to Canuck Motors",
        title: "You've been invited",
        pre: "Accept your invitation.",
        text: "You've been invited to create an account at Canuck Motors. Tap the button below to accept.",
        button: { label: "Accept invitation", url: linkFor(d, d.token_hash) },
      });
      break;
    case "email_change":
      mails.push({
        to: user.new_email || user.email,
        subject: "Confirm your new email address",
        title: "Confirm your new email address",
        pre: "Confirm the change to your Canuck Motors account.",
        text: `Hi ${name}, tap the button below to confirm the change of email address on your Canuck Motors account.`,
        button: { label: "Confirm email change", url: linkFor(d, d.token_hash) },
      });
      if (user.new_email && d.token_hash_new && d.token_hash) {
        mails.push({
          to: user.email,
          subject: "Confirm your email address change",
          title: "Confirm the email address change",
          pre: "Approve the change to your Canuck Motors account.",
          text: `Hi ${name}, someone asked to change the email on your Canuck Motors account to ${user.new_email}. Tap the button below to approve it. If this wasn't you, ignore this email.`,
          button: { label: "Approve change", url: linkFor(d, d.token_hash_new) },
        });
      }
      break;
    case "reauthentication":
      mails.push({
        to: user.email,
        subject: "Your Canuck Motors confirmation code",
        title: "Your confirmation code",
        pre: "Enter this code to continue.",
        text: `Hi ${name}, enter this code to confirm it's you:`,
        code: d.token,
      });
      break;
    default:
      return NextResponse.json({ error: { http_code: 400, message: `Unsupported email type: ${d.email_action_type}` } }, { status: 400 });
  }

  try {
    for (const m of mails) {
      await sendAppEmail({
        department: "orders",
        authentication: true,
        to: m.to,
        subject: m.subject,
        text: [m.text, m.button ? m.button.url : `Code: ${m.code}`, "If you didn't request this, you can ignore this email.", "Canuck Motors"].join("\n\n"),
        html: brandedEmail({
          preheader: m.pre,
          title: m.title,
          blocks: [
            { type: "text", text: m.text },
            ...(m.button ? [{ type: "button" as const, label: m.button.label, url: m.button.url }] : []),
            ...(m.code ? [{ type: "box" as const, title: "Code", lines: [m.code] }] : []),
            { type: "note", text: "If you didn't request this, you can safely ignore this email." },
          ],
        }),
      });
    }
  } catch {
    console.error("[auth email] SMTP delivery failed");
    return NextResponse.json({ error: { http_code: 500, message: "Could not send the email" } }, { status: 500 });
  }

  return NextResponse.json({});
}
