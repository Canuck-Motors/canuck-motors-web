"use client";

import Image from "next/image";
import PasswordInput from "@/components/PasswordInput";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const field =
  "w-full rounded-2xl border border-black/10 bg-white px-4 py-3.5 text-sm font-medium text-ink shadow-sm outline-none transition focus:border-brand/60 focus:ring-4 focus:ring-brand/10";

export default function RegisterPage() {
  const [supabase] = useState(() => createClient());
  const router = useRouter();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const noticeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message) noticeRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [message]);
  const [loading, setLoading] = useState(false);
  const [emailTaken, setEmailTaken] = useState(false);

  // live check: is there already an account with this email?
  useEffect(() => {
    const value = email.trim().toLowerCase();
    setEmailTaken(false);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/auth/email-exists", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: value }),
          signal: controller.signal,
        });
        const json = (await res.json()) as { exists?: boolean };
        setEmailTaken(Boolean(json.exists));
      } catch {
        /* ignore: the real check also happens on submit */
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [email]);

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage("");
    setSuccess(false);

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedFirstName = firstName.trim();
    const normalizedLastName = lastName.trim();

    if (emailTaken) {
      setMessage("This email is already registered. Please log in instead.");
      return;
    }

    if (!normalizedFirstName || !normalizedLastName) {
      setMessage("Please enter your first and last name.");
      return;
    }

    if (password.length < 8) {
      setMessage("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }

    setLoading(true);

    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: {
        data: {
          first_name: normalizedFirstName,
          last_name: normalizedLastName,
        },
      },
    });

    setLoading(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    // Supabase answers "success" for an email that already exists but returns no identities
    if (data.user && (data.user.identities ?? []).length === 0) {
      setEmailTaken(true);
      setMessage("This email is already registered. Please log in instead.");
      return;
    }

    if (data.session) {
      router.replace("/");
      router.refresh();
      return;
    }

    setSuccess(true);
    setMessage(
      "Account created. Check your email to confirm your account, then log in."
    );
  };

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-ink lg:block">
        <video
          autoPlay
          muted
          loop
          playsInline
          className="absolute inset-0 h-full w-full object-cover"
        >
          <source src="/hero/login.mp4" type="video/mp4" />
        </video>

        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,8,8,0.28),rgba(8,8,8,0.92))]" />

        <div className="absolute inset-x-0 bottom-0 p-12 xl:p-16">
          <p className="text-xs font-black uppercase tracking-[0.22em] text-brand">
            Canuck Motors
          </p>
          <h2 className="mt-4 max-w-lg text-5xl font-black leading-[1.02] tracking-[-0.04em] text-white">
            Join North America&apos;s parts experts.
          </h2>
          <p className="mt-5 max-w-md text-base leading-7 text-white/65">
            Create an account to save vehicles, track orders, and check out
            faster.
          </p>
        </div>
      </section>

      <section className="relative flex items-center justify-center overflow-hidden bg-[linear-gradient(145deg,#fff,#fff7ed)] px-6 py-12">
        <div className="relative mx-auto w-full max-w-md rounded-[30px] border border-black/5 bg-white p-7 shadow-[0_24px_70px_rgba(0,0,0,0.10)] sm:p-9">
          <Link
            href="/"
            aria-label="Canuck Motors home"
            className="flex justify-center"
          >
            <Image
              src="/logo/canuck-motors-icon.png"
              alt="Canuck Motors"
              width={160}
              height={110}
              priority
              className="h-20 w-auto"
            />
          </Link>

          <h1 className="mt-7 text-center text-3xl font-black tracking-[-0.035em] text-ink">
            Create your account
          </h1>
          <p className="mt-2 text-center text-sm text-muted-foreground">
            Create a Canuck Motors account for faster checkout and order tracking.
          </p>

          {message && (
            <div
              ref={noticeRef}
              role={success ? "status" : "alert"}
              aria-live="polite"
              className={`cm-notice mt-6 flex items-start gap-3 rounded-2xl border px-4 py-4 text-sm ${
                success
                  ? "border-green-200 bg-green-50 text-green-800 shadow-[0_10px_30px_rgba(22,163,74,0.18)]"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {success ? (
                <span className="cm-notice-icon relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-600 text-white">
                  <span className="cm-notice-ring absolute inset-0 rounded-full bg-green-500" aria-hidden="true" />
                  <svg className="relative h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="M3 7l9 6 9-6" />
                  </svg>
                </span>
              ) : null}
              <span className="min-w-0 pt-0.5 font-semibold leading-snug">
                {success ? (
                  <>
                    <span className="block text-base font-black">Verify your email</span>
                    <span className="font-medium">{message}</span>
                  </>
                ) : (
                  message
                )}
              </span>
            </div>
          )}
          <style>{`
            @keyframes cm-notice-in { 0% { opacity: 0; transform: translateY(-14px) scale(0.96); } 60% { transform: translateY(2px) scale(1.01); } 100% { opacity: 1; transform: none; } }
            @keyframes cm-notice-ring { 0% { transform: scale(1); opacity: 0.55; } 100% { transform: scale(1.9); opacity: 0; } }
            @keyframes cm-notice-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
            .cm-notice { animation: cm-notice-in 0.5s cubic-bezier(0.2, 0.9, 0.3, 1) both; }
            .cm-notice-ring { animation: cm-notice-ring 1.6s ease-out 3; }
            .cm-notice-icon svg { animation: cm-notice-bob 1.4s ease-in-out 3; }
            @media (prefers-reduced-motion: reduce) { .cm-notice, .cm-notice-ring, .cm-notice-icon svg { animation: none; } }
          `}</style>

          <form onSubmit={handleRegister} className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="first-name"
                  className="mb-1.5 block text-sm font-medium text-ink"
                >
                  First name
                </label>
                <input
                  id="first-name"
                  name="firstName"
                  type="text"
                  autoComplete="given-name"
                  required
                  placeholder="John"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className={field}
                />
              </div>
              <div>
                <label
                  htmlFor="last-name"
                  className="mb-1.5 block text-sm font-medium text-ink"
                >
                  Last name
                </label>
                <input
                  id="last-name"
                  name="lastName"
                  type="text"
                  autoComplete="family-name"
                  required
                  placeholder="Smith"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className={field}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={emailTaken}
                className={`${field} ${emailTaken ? "border-red-400 focus:border-red-500 focus:ring-red-100" : ""}`}
              />
              {emailTaken && (
                <p role="alert" className="mt-1.5 text-sm font-medium text-red-600">
                  This email is already registered.{" "}
                  <Link href="/login" className="font-bold underline">
                    Log in
                  </Link>{" "}
                  or{" "}
                  <Link href="/auth/forgot-password" className="font-bold underline">
                    reset your password
                  </Link>
                  .
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                Password
              </label>
              <PasswordInput
                id="password"
                name="password"
                autoComplete="new-password"
                required
                minLength={8}
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={field}
              />
            </div>

            <div>
              <label
                htmlFor="confirm-password"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                Confirm password
              </label>
              <PasswordInput
                id="confirm-password"
                name="confirmPassword"
                autoComplete="new-password"
                required
                minLength={8}
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={field}
              />
            </div>

            <button
              type="submit"
              disabled={loading || emailTaken}
              className="cm-button-primary mt-2 w-full py-3.5 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Creating account..." : "Register"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-semibold text-brand hover:underline"
            >
              Log in
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
