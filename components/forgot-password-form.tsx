"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, RotateCw } from "lucide-react";
import MailScene, { type MailStage } from "@/components/auth-mail-scene";
import { createClient } from "@/lib/supabase/client";

const WAIT = 60; // seconds before the email can be sent again

const INBOXES: { name: string; url: string; domains: RegExp }[] = [
  { name: "Gmail", url: "https://mail.google.com/mail/u/0/#inbox", domains: /^(gmail|googlemail)\.com$/ },
  { name: "Outlook", url: "https://outlook.live.com/mail/0/", domains: /^(outlook|hotmail|live|msn)\.(com|ca)$/ },
  { name: "Yahoo Mail", url: "https://mail.yahoo.com/", domains: /^(yahoo\.(com|ca)|ymail\.com)$/ },
  { name: "iCloud Mail", url: "https://www.icloud.com/mail", domains: /^(icloud|me|mac)\.com$/ },
];

const STEPS = ["Open the email from Canuck Motors", "Click the reset link", "Choose your new password"];

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [resent, setResent] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [wait, setWait] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);

  const address = email.trim().toLowerCase();
  const looksRight = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(address);
  const inbox = INBOXES.find((i) => i.domains.test(address.split("@")[1] ?? ""));
  const stage: MailStage = isLoading ? "sending" : sent ? "sent" : looksRight ? "ready" : "idle";

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  useEffect(() => {
    if (sent) title.current?.focus();
  }, [sent]);

  const send = async (again: boolean) => {
    setIsLoading(true);
    setError(null);
    setResent(false);
    try {
      // This URL must be allowed in Supabase: Authentication > URL Configuration
      const [{ error }] = await Promise.all([
        createClient().auth.resetPasswordForEmail(address, {
          redirectTo: `${window.location.origin}/auth/update-password`,
        }),
        new Promise((done) => setTimeout(done, 900)), // long enough to see the envelope leave
      ]);
      if (error) throw error;
      setSent(true);
      setResent(again);
      setWait(WAIT);
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="grid lg:min-h-[calc(100svh-8rem)] lg:grid-cols-2">
      <section className="relative flex items-center justify-center overflow-hidden bg-ink px-6 py-6 lg:p-12">
        <div className="w-full max-w-[220px] sm:max-w-[280px] lg:max-w-[460px]">
          <MailScene stage={stage} />
        </div>
      </section>

      <section className="flex items-center justify-center bg-[linear-gradient(145deg,#fff,#fff7ed)] px-6 py-10 lg:py-12">
        <div className="w-full max-w-md rounded-[30px] border border-black/5 bg-white p-7 shadow-[0_24px_70px_rgba(0,0,0,0.10)] sm:p-9">
          {sent ? (
            <div key="sent" className="cm-mail-panel">
              <h1 ref={title} tabIndex={-1} className="text-3xl font-black tracking-[-0.035em] text-ink outline-none">Check Your Email</h1>
              <p className="mt-2 text-sm font-semibold text-green-700">Password reset instructions sent</p>
              <p className="mt-4 break-all rounded-2xl bg-black/[0.04] px-4 py-3 text-sm font-bold text-ink" data-no-translate>{address}</p>
              <p className="mt-4 text-sm leading-6 text-muted-foreground">
                If you registered using your email and password, you will receive a password reset email.
              </p>

              <ol className="mt-5 space-y-3">
                {STEPS.map((step, i) => (
                  <li key={step} className="flex items-center gap-3 text-sm font-medium text-ink">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-xs font-black text-white" data-no-translate>{i + 1}</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>

              {inbox && (
                <a href={inbox.url} target="_blank" rel="noopener noreferrer" className="cm-button-primary mt-6 flex w-full items-center justify-center gap-2 py-3.5">
                  <span><span>Open</span> <span data-no-translate>{inbox.name}</span></span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              )}

              <button
                type="button"
                onClick={() => send(true)}
                disabled={wait > 0 || isLoading}
                className="relative mt-3 flex min-h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-full border border-black/10 px-5 text-sm font-bold text-ink transition hover:border-ink disabled:cursor-not-allowed disabled:text-muted-foreground disabled:hover:border-black/10"
              >
                {wait > 0 && <span className="absolute inset-y-0 left-0 w-full origin-left bg-black/[0.05] transition-transform duration-1000 ease-linear" style={{ transform: `scaleX(${wait / WAIT})` }} aria-hidden="true" />}
                <RotateCw className={`relative h-4 w-4 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
                {isLoading ? <span className="relative">Sending...</span> : wait > 0 ? (
                  <span className="relative tabular-nums"><span>Send again in</span> <span data-no-translate>{wait}s</span></span>
                ) : <span className="relative">Send again</span>}
              </button>

              <p role="status" className="mt-3 text-center text-sm font-medium text-green-700 empty:hidden">{resent && "Sent again. Check your spam folder too."}</p>
              {error && <p role="alert" className="cm-shake mt-3 text-center text-sm font-medium text-red-600">{error}</p>}

              <div className="mt-5 flex flex-wrap justify-between gap-3 text-sm font-medium">
                <button type="button" onClick={() => { setSent(false); setResent(false); setError(null); }} className="text-brand hover:underline">Use a different email</button>
                <Link href="/login" className="text-ink hover:underline">Back to login</Link>
              </div>
            </div>
          ) : (
            <div key="form" className="cm-mail-panel">
              <h1 className="text-3xl font-black tracking-[-0.035em] text-ink">Reset Your Password</h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Type in your email and we&apos;ll send you a link to reset your password
              </p>
              <form onSubmit={(e) => { e.preventDefault(); void send(false); }} className="mt-7">
                <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-ink">Email</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@example.com"
                  required
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setError(null); setWait(0); }}
                  className="w-full rounded-2xl border border-black/10 bg-white px-4 py-3.5 text-base font-medium text-ink shadow-sm outline-none transition focus:border-brand/60 focus:ring-4 focus:ring-brand/10 sm:text-sm"
                />
                {error && <p role="alert" className="cm-shake mt-3 text-sm font-medium text-red-600">{error}</p>}
                <button type="submit" disabled={isLoading} className="cm-button-primary group mt-5 flex w-full items-center justify-center gap-2 py-3.5 disabled:cursor-not-allowed disabled:opacity-60">
                  <span>{isLoading ? "Sending..." : "Send reset email"}</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
                </button>
              </form>
              <Link href="/login" className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-ink hover:underline">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back to login</span>
              </Link>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
