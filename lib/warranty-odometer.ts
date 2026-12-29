import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";

export type OdometerReading =
  | { ok: true; km: number; miles?: number }
  | { ok: false; reason: "unreadable" | "unavailable" };

// Reads the odometer number from a dashboard photo. Returns kilometres.
export async function readOdometer(image: Buffer): Promise<OdometerReading> {
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, reason: "unavailable" };
  try {
    const jpeg = await sharp(image)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer();
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const res = await client.messages.create({
      model: process.env.WARRANTY_OCR_MODEL ?? "claude-sonnet-5-5",
      max_tokens: 120,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: "image/jpeg", data: jpeg.toString("base64") },
            },
            {
              type: "text",
              text:
                "This should be a vehicle dashboard photo. Read the TOTAL odometer (not the trip meter). " +
                'Reply with JSON only: {"value": <integer or null>, "unit": "km" | "mi" | null}. ' +
                "Use null if no total odometer reading is clearly visible.",
            },
          ],
        },
      ],
    });
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    console.log("[odometer] model reply:", text.slice(0, 200));
    const m = text.match(/\{[\s\S]*\}/);
    const j = m ? JSON.parse(m[0]) : null;
    const value = Number(j?.value);
    if (!j || j.value == null || !Number.isFinite(value) || value < 0)
      return { ok: false, reason: "unreadable" };
    const km = j.unit === "mi" ? Math.round(value * 1.609344) : Math.round(value);
    return { ok: true, km, ...(j.unit === "mi" ? { miles: Math.round(value) } : {}) };
  } catch (e) {
    console.warn("Odometer read failed", e instanceof Error ? e.name + ": " + e.message.slice(0, 300) : "unknown");
    return { ok: false, reason: "unavailable" };
  }
}

// Typed value and photo reading must agree (small tolerance for rounding and mile conversion).
export function odometerMatches(entered: number, read: number) {
  return Math.abs(entered - read) <= Math.max(3, Math.round(entered * 0.005));
}

export function odometerMessage(entered: number, read: number, miles?: number) {
  if (miles)
    return (
      "Your odometer is in miles (" + miles.toLocaleString("en-CA") + " mi). Please enter it in kilometres: about " + read.toLocaleString("en-CA") + " km."
    );
  return (
    "The photo shows about " +
    read.toLocaleString("en-CA") +
    " km, but you entered " +
    entered.toLocaleString("en-CA") +
    " km. Please correct the number or upload a clearer photo."
  );
}
