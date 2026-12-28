import { connection } from "next/server";
import { randomBytes } from "node:crypto";
import { readTicket, storefront } from "@/lib/auth-link";
import { createClient } from "@/lib/supabase/server";

const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "same-origin",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
};

// Isolate the fragment from the app layout, analytics and third-party scripts.
// A scanner fetching the email URL cannot consume the token with a GET.
export async function GET() {
  await connection();
  const nonce = randomBytes(18).toString("base64");
  const html = `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Verify your email | Canuck Motors</title>
<style nonce="${nonce}">
*{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;background:#f4f5f6;color:#191b1f;font:16px/1.55 system-ui,sans-serif}
main{background:white;width:min(92%,440px);padding:clamp(24px,6vw,42px);border-radius:16px;border-top:5px solid #c82027;box-shadow:0 10px 40px #13182010}
strong{font-size:14px;letter-spacing:.12em}strong span{color:#bd1b22}h1{line-height:1.2;font-size:26px;margin:30px 0 12px}p{color:#50545a}
button{cursor:pointer;font:inherit;font-weight:650;color:white;background:#bd1b22;border:0;border-radius:8px;padding:13px;width:100%;margin-top:12px}button:disabled{opacity:.65}a{color:#a0171a}
</style></head><body><main><strong>CANUCK <span>MOTORS</span></strong>
<h1>Verify your email</h1>
<p id="message">Open the original link from your email in a browser with JavaScript enabled.</p>
<form method="post" action="/verify" hidden autocomplete="off"><button>Verify and continue</button></form>
<p><a href="/login">Back to sign in</a></p></main>
<script nonce="${nonce}">
(() => {
  const code = location.hash.slice(1);
  history.replaceState(null, "", "/verify");
  if (!/^[A-Za-z0-9_-]{40,2048}$/.test(code)) return;
  const form = document.forms[0];
  document.getElementById("message").textContent = "Continue only if you requested this email. If you requested a password reset, you’ll choose a new password next.";
  form.hidden = false;
  form.addEventListener("formdata", event => event.formData.set("code", code));
  form.addEventListener("submit", () => {
    form.querySelector("button").disabled = true;
    form.querySelector("button").textContent = "Verifying…";
  });
})();
</script></body></html>`;
  return new Response(html, { headers: {
    ...headers, "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'nonce-" + nonce + "'; style-src 'nonce-" + nonce + "'",
  } });
}

function go(path: string) {
  return new Response(null, { status: 303, headers: { ...headers, Location: path } });
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== storefront() ||
      !request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded") ||
      Number(request.headers.get("content-length")) > 4096) {
    return new Response(null, { status: 403, headers });
  }
  const failed = "/auth/error?error=This%20link%20is%20invalid%20or%20expired.%20Request%20a%20new%20email.";
  const code = new URLSearchParams(await request.text()).get("code");
  const ticket = code && readTicket(code);
  if (!ticket) return go(failed);
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type: ticket.type, token_hash: ticket.token_hash });
  return go(error ? failed : ticket.next);
}
