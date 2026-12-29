import { createHmac, timingSafeEqual } from "node:crypto";
import { InputError } from "@/lib/warranty-screen";

// Free Sightengine plans can't check video. The browser sends still frames, we screen them
// as photos, and this signed token ties the passing score to one specific video file.
type Claim = { u: string; i: number; n: number; h: string };
const key = () => process.env.SIGHTENGINE_API_SECRET || "";
const sign = (body: string) =>
  createHmac("sha256", key()).update("warranty-frames:" + body).digest("base64url");

export function signFrames(c: Claim, score: number) {
  const body = Buffer.from(
    JSON.stringify({ ...c, s: score, e: Date.now() + 30 * 60000 }),
  ).toString("base64url");
  return body + "." + sign(body);
}

export function verifyFrames(token: unknown, c: Claim) {
  const fail = new InputError(
    "The video check didn’t finish. Please choose the video again and retry.",
  );
  if (typeof token !== "string" || !key()) throw fail;
  const [body, sig] = token.split(".");
  if (!body || !sig) throw fail;
  const a = Buffer.from(sig),
    b = Buffer.from(sign(body));
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw fail;
  let v: (Claim & { s: number; e: number }) | null = null;
  try {
    v = JSON.parse(Buffer.from(body, "base64url").toString());
  } catch {}
  if (
    !v ||
    v.u !== c.u ||
    v.i !== c.i ||
    v.n !== c.n ||
    v.h !== c.h ||
    !(v.e > Date.now()) ||
    typeof v.s !== "number" ||
    !(v.s >= 0 && v.s < 0.5)
  )
    throw fail;
  return v.s;
}
