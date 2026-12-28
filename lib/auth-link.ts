import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const targets = {
  signup: "/account",
  recovery: "/auth/update-password",
  magiclink: "/account",
  invite: "/auth/update-password",
  email_change: "/account",
} as const;

type Purpose = keyof typeof targets;
type Ticket = { type: Purpose; token_hash: string; expires: number };

export function storefront() {
  const site = new URL(process.env.NEXT_PUBLIC_SITE_URL?.trim() || "");
  if (site.hostname.endsWith(".supabase.co") ||
      (site.protocol !== "https:" && site.hostname !== "localhost")) {
    throw new Error("Invalid storefront URL for authentication emails");
  }
  return site.origin;
}

function linkKey() {
  const key = Buffer.from(process.env.AUTH_LINK_KEY ?? "", "base64");
  if (key.length !== 32) throw new Error("Invalid AUTH_LINK_KEY configuration");
  return key;
}

// The wrapper hides Supabase credentials. Supabase verifyOtp atomically
// redeems the underlying single-use token, including across deployments.
export function privateLink(action: string, tokenHash: string) {
  const type = action === "magic_link" ? "magiclink" : action;
  if (!Object.prototype.hasOwnProperty.call(targets, type) || !tokenHash) {
    throw new Error("Invalid verification request");
  }
  const origin = storefront();
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", linkKey(), nonce);
  cipher.setAAD(Buffer.from(origin + "/verify/v1"));
  const payload = JSON.stringify({
    type, token_hash: tokenHash, expires: Date.now() + 60 * 60 * 1000,
  });
  const data = Buffer.concat([nonce, cipher.update(payload, "utf8"), cipher.final(), cipher.getAuthTag()]);
  return origin + "/verify#" + data.toString("base64url");
}

export function readTicket(code: string) {
  if (!/^[A-Za-z0-9_-]{40,2048}$/.test(code)) return null;
  const data = Buffer.from(code, "base64url");
  if (data.toString("base64url") !== code) return null;
  const decipher = createDecipheriv("aes-256-gcm", linkKey(), data.subarray(0, 12));
  decipher.setAAD(Buffer.from(storefront() + "/verify/v1"));
  decipher.setAuthTag(data.subarray(-16));
  try {
    const payload = Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()]);
    const ticket = JSON.parse(payload.toString("utf8")) as Ticket;
    if (!ticket.token_hash || !Number.isFinite(ticket.expires) || ticket.expires <= Date.now() ||
        !Object.prototype.hasOwnProperty.call(targets, ticket.type)) return null;
    return { type: ticket.type, token_hash: ticket.token_hash, next: targets[ticket.type] };
  } catch {
    return null;
  }
}
