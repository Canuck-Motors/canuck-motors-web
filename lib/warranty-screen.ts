export class InputError extends Error {}
type Result = { type?: { ai_generated?: unknown } };

function unavailable(video: boolean) {
  return new InputError(
    "We couldn’t check your " +
      (video ? "video" : "photo") +
      " right now. Your file is still selected. Try again in a few minutes.",
  );
}
export function screenScore(
  value: { status?: string; data?: { frames?: Result[] } } & Result,
  video: boolean,
) {
  const rows = video ? value?.data?.frames : [value];
  if (value?.status !== "success" || !Array.isArray(rows) || !rows.length)
    throw unavailable(video);
  let max = 0;
  let incomplete = false;
  for (const row of rows) {
    const n = row?.type?.ai_generated;
    if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 1) {
      incomplete = true;
      continue;
    }
    max = Math.max(max, n);
  }
  if (max >= 0.5)
    throw new InputError(
      video
        ? "Video not accepted. This video may be AI-generated. Record the actual part and the problem with your phone or camera, then upload the original recording."
        : "This photo may be AI-generated. Please take a new photo with your phone or camera and choose the original file.",
    );
  if (incomplete) throw unavailable(video);
  return max;
}

export async function screen(file: File, video: boolean) {
  const data = new FormData();
  data.set(
    "media",
    file,
    video
      ? file.type === "video/quicktime"
        ? "clip.mov"
        : "clip.mp4"
      : file.type === "image/png"
        ? "photo.png"
        : "photo.jpg",
  );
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
  }).catch(() => null);
  const result = await res?.json().catch(() => null);
  if (!res?.ok || result?.status !== "success") {
    // Only log numeric diagnostics. Never log media, credentials or raw provider messages.
    const code = result?.error?.code;
    console.warn("Warranty screening failed", {
      video,
      status: res?.status ?? 0,
      code: Number.isInteger(code) ? code : undefined,
    });
    if (
      video &&
      (Number(code) === 3701 ||
        Number(code) === 710 ||
        Number(code) === 10 ||
        result?.error?.type === "media_error")
    )
      throw new InputError(
        "Video not accepted. We couldn’t verify this recording. Please choose an original camera video under 60 seconds (.mp4 or .mov, maximum 4 MB). If this keeps happening, contact support.",
      );
    if (res?.status === 413 || res?.status === 415)
      throw new InputError(
        video
          ? "We couldn’t read this video. Choose a short MP4 or MOV recording under 4 MB."
          : "We couldn’t read this photo. Choose a JPG or PNG under 4 MB.",
      );
    throw unavailable(video);
  }
  return screenScore(result, video);
}
