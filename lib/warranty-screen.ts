export class InputError extends Error {}
type Result = { type?: { ai_generated?: unknown } };
export function screenScore(
  value: { status?: string; data?: { frames?: Result[] } } & Result,
  video: boolean,
) {
  const rows = video ? value?.data?.frames : [value];
  if (value?.status !== "success" || !Array.isArray(rows) || !rows.length)
    throw new InputError(
      "We couldn’t verify this file. Try another capture or contact support.",
    );
  let max = 0;
  for (const row of rows) {
    const n = row?.type?.ai_generated;
    if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 1)
      throw new InputError("Incomplete verification. Try another capture.");
    max = Math.max(max, n);
  }
  if (max >= 0.5)
    throw new InputError(
      "This file was flagged as possibly AI-generated and wasn’t saved. Try an original camera capture or contact support.",
    );
  return max;
}
export async function screen(file: File, video: boolean) {
  const data = new FormData();
  data.set("media", file, video ? "clip.mp4" : "photo.jpg");
  data.set("models", "genai");
  if (video) data.set("interval", "0.5");
  data.set("api_user", process.env.SIGHTENGINE_API_USER!);
  data.set("api_secret", process.env.SIGHTENGINE_API_SECRET!);
  const path = video ? "video/check-sync" : "check";
  const res = await fetch("https://api.sightengine.com/1.0/" + path + ".json", {
    method: "POST",
    body: data,
    cache: "no-store",
    signal: AbortSignal.timeout(40000),
  });
  if (!res.ok)
    throw new InputError(
      "Verification is unavailable. Please retry or contact support.",
    );
  return screenScore(await res.json(), video);
}
