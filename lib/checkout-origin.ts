// Only use origins set by the deployment, never arbitrary request hosts.
export function checkoutOrigin(
  origin: string | null,
  env: Record<string, string | undefined>
) {
  if (env.VERCEL_ENV === "preview") {
    const allowed = [env.VERCEL_BRANCH_URL, env.VERCEL_URL]
      .filter(Boolean)
      .map(host => "https://" + host);
    if (origin && allowed.includes(origin)) return origin;
    if (allowed.length) return allowed[0];
    throw new Error("No Vercel preview URL configured");
  }
  if ((!env.VERCEL_ENV || env.VERCEL_ENV === "development") &&
      origin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;
  return new URL(env.NEXT_PUBLIC_SITE_URL ||
    (env.VERCEL_URL ? "https://" + env.VERCEL_URL : "http://localhost:3000")).origin;
}
