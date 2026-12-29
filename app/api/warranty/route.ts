import { sealTail, joinVideo } from "@/lib/warranty-parts";
import { after } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { actor, bucket, enabled, orderInfo, validTicket } from "@/lib/warranty";
import { flushWarranty } from "@/lib/warranty-mail";
import { createWarrantyLabel } from "@/lib/warranty-label";
import { screen, InputError } from "@/lib/warranty-screen";
import { createHash } from "node:crypto";
import { signFrames, verifyFrames } from "@/lib/warranty-frames";
import { readOdometer, odometerMatches, odometerMessage } from "@/lib/warranty-odometer";
import {
  actions,
  installationError,
  kinds,
  type Kind,
  type Status,
} from "@/lib/warranty-model";

const ocrHits = new Map<string, number[]>();
const uuid = z.string().uuid();
const base = z.object({
  order: uuid,
  item: z.coerce.number().int().positive(),
  unit: z.coerce.number().int().positive(),
});
const text = z.string().trim().min(1).max(100);
const km = z
  .string()
  .regex(/^\d{1,7}$/)
  .transform(Number);
const vehicle = z.object({
  year: z
    .string()
    .regex(/^\d{4}$/)
    .refine((y) => +y >= 1886 && +y <= new Date().getFullYear() + 1),
  make: text,
  model: text,
  trim: text,
  engine: text,
  vin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^(?:[A-HJ-NPR-Z0-9]{6})?$/),
  position: z.string().trim().max(80),
});
const claim = z.object({
  odometer: uuid,
  part: uuid,
  video: uuid,
  issue: z.string().trim().min(10).max(2000),
  km,
  installed: z.string().date(),
});
const fail = (message: string, status = 400) =>
  Response.json({ error: message }, { status });
const unavailable = () =>
  fail(
    "This action isn’t available. Refresh your order to check its status.",
    409,
  );

async function upload(
  file: File,
  kind: Kind,
  user: string,
  item_id: number,
  unit: number,
  stage: boolean,
  token?: string,
  enteredKm?: number,
  frameToken?: string,
) {
  const db = createAdminClient();
  if ((stage || token) && kind === "label")
    throw new InputError("Invalid upload.");
  if (!file.size || file.size > 4000000)
    throw new InputError(
      "Choose a video or photo up to 6 MB.",
    );
  const { count, error } = await db
    .from("warranty_files")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", user)
    .gt("created_at", new Date(Date.now() - 3600000).toISOString());
  if (error || count === null || count >= (kind === "label" ? 150 : 36))
    throw new InputError(
      "Upload limit reached. Try again later or contact support.",
    );

  const tempMime = "application/octet-stream";
  if (stage) {
    if (file.size > 2000000 || token)
      throw new InputError("Choose a file up to 6 MB.");
    const { bytes, key } = sealTail(Buffer.from(await file.arrayBuffer()));
    const { data: pending, error: err } = await db
      .from("warranty_files")
      .insert({ owner_id: user, item_id, unit, kind, mime: tempMime })
      .select("id")
      .single();
    if (err) throw err;
    const { error: saveError } = await db.storage
      .from(bucket)
      .upload(pending.id, bytes, { contentType: tempMime, upsert: false });
    if (saveError) throw saveError;
    return Response.json({ id: pending.id + "." + key });
  }
  if (token) {
    const [id, key] = token.split(".");
    const retry = "The upload was interrupted. Please try again.";
    if (!uuid.safeParse(id).success || !key || key.length !== 43)
      throw new InputError(retry);
    const { data: pending } = await db
      .from("warranty_files")
      .select("id")
      .eq("id", id)
      .eq("owner_id", user)
      .eq("item_id", item_id)
      .eq("unit", unit)
      .eq("kind", kind)
      .eq("mime", tempMime)
      .eq("ready", false)
      .eq("attached", false)
      .gt("created_at", new Date(Date.now() - 600000).toISOString())
      .maybeSingle();
    if (!pending) throw new InputError(retry);
    const storage = db.storage.from(bucket);
    try {
      const { data } = await storage.download(id);
      if (!data) throw new InputError(retry);
      file = joinVideo(file, Buffer.from(await data.arrayBuffer()), key);
    } catch {
      throw new InputError(retry);
    } finally {
      await storage.remove([id]);
    }
  }
  const head = Buffer.from(await file.slice(0, 16).arrayBuffer());
  const mime =
    kind === "label" && head.toString("ascii", 0, 5) === "%PDF-"
      ? "application/pdf"
      : kind === "video" && head.toString("ascii", 4, 8) === "ftyp"
        ? head.toString("ascii", 8, 12) === "qt  "
          ? "video/quicktime"
          : "video/mp4"
        : kind !== "label" && kind !== "video"
          ? head.toString("hex").startsWith("ffd8ff")
            ? "image/jpeg"
            : head.toString("hex").startsWith("89504e470d0a1a0a")
              ? "image/png"
              : null
          : null;
  if (!mime || mime !== file.type)
    throw new InputError(
      "Check the file type. Use JPG or PNG photos, MP4 or MOV video, or a PDF for postage.",
    );
  const { data: row, error: e } = await db
    .from("warranty_files")
    .insert({ owner_id: user, item_id, unit, kind, mime })
    .select("id")
    .single();
  if (e) throw e;
  // Send bytes to the classifier first. A failed scan leaves only a rate-limit record.
  let score: number | null;
  if (kind === "label") score = null;
  else if (kind === "video" && process.env.SIGHTENGINE_VIDEO_API !== "true") {
    // Free plan: the passing frame check is bound to this exact file by its hash.
    const hash = createHash("sha256")
      .update(Buffer.from(await file.arrayBuffer()))
      .digest("hex");
    score = verifyFrames(frameToken, { u: user, i: item_id, n: unit, h: hash });
  } else score = await screen(file, kind === "video");
  if ((kind === "odometer" || kind === "baseline") && enteredKm !== undefined) {
    const read = await readOdometer(Buffer.from(await file.arrayBuffer()));
    if (read.ok && !odometerMatches(enteredKm, read.km))
      throw new InputError(odometerMessage(enteredKm, read.km, read.miles));
  }
  const saved = await db.storage
    .from(bucket)
    .upload(row.id, file, { contentType: mime, upsert: false });
  if (saved.error) throw saved.error;
  const ready = await db
    .from("warranty_files")
    .update({ ready: true, score })
    .eq("id", row.id);
  if (ready.error) throw ready.error;
  return Response.json({ id: row.id });
}

export async function POST(req: Request) {
  try {
    if (req.headers.get("origin") !== new URL(req.url).origin)
      return fail("Invalid origin", 403);
    if (Number(req.headers.get("content-length")) > 4100000)
      return fail(
        "Upload too large. Choose a video or photo up to 6 MB.",
        413,
      );
    const f = await req.formData();
    const body = Object.fromEntries(f);
    const admin = body.admin === "1";
    const user = await actor(admin);
    if (!user) return fail("Please sign in again.", 403);
    if (body.check === "odometer") {
      const photo = body.file;
      if (admin || !(photo instanceof File) || !photo.size || photo.size > 3000000)
        return fail("Choose a photo to check.");
      const key = "ocr:" + user;
      const now = Date.now();
      const hits = (ocrHits.get(key) ?? []).filter((t) => now - t < 3600000);
      if (hits.length >= 30) return fail("Too many checks. Try again later.", 429);
      ocrHits.set(key, [...hits, now]);
      const entered = /^\d{1,7}$/.test(String(body.km ?? "")) ? Number(body.km) : null;
      const read = await readOdometer(Buffer.from(await photo.arrayBuffer()));
      if (!read.ok) return Response.json({ status: read.reason });
      return Response.json({
        status: entered === null ? "read" : odometerMatches(entered, read.km) ? "match" : "mismatch",
        km: read.km,
        miles: read.miles,
      });
    }
    const { order, item, unit } = base.parse(body);
    const state = await orderInfo(order, admin ? undefined : user);
    const entry = state?.units.find(
      (u) => u.item.id === item && u.unit === unit,
    );
    if (!state || !entry) return unavailable();
    const record = entry.record;
    if (admin) {
      if (!record) return unavailable();
    } else {
      if (!enabled())
        return fail("Verification is unavailable. Contact support.", 503);
      if (!state.eligible || (!record && !state.open)) return unavailable();
      if (
        record &&
        (record.status !== "registered" ||
          !validTicket(String(body.ticket), user, record.id))
      )
        return fail(
          "Claim link expired or already used. Open the order for a fresh link.",
          409,
        );
    }
    if (body.check === "frames") {
      if (admin || !record || body.consent !== "yes") return unavailable();
      const hash = String(body.hash || "");
      const frames = f.getAll("frames");
      if (
        !/^[0-9a-f]{64}$/.test(hash) ||
        frames.length < 3 ||
        frames.length > 8 ||
        !frames.every((x): x is File => x instanceof File && x.size > 0 && x.size < 700000)
      )
        return fail("We couldn’t read frames from this video. Try a different recording.");
      for (const fr of frames as File[]) {
        const head = Buffer.from(await fr.slice(0, 3).arrayBuffer());
        if (head.toString("hex") !== "ffd8ff")
          return fail("We couldn’t read frames from this video. Try a different recording.");
      }
      const now = Date.now();
      const key = "frames:" + user;
      const hits = (ocrHits.get(key) ?? []).filter((t) => now - t < 3600000);
      if (hits.length >= 12) return fail("Too many video checks. Try again later.", 429);
      ocrHits.set(key, [...hits, now]);
      // One odd frame (motion blur, compression) shouldn't reject an honest video.
      const scores = await Promise.all(
        (frames as File[]).map((fr) => screen(fr, false, true)),
      );
      const flagged = scores.filter((x) => x >= 0.5).length;
      if (flagged >= 2 || Math.max(...scores) >= 0.85)
        return fail(
          "Video not accepted. This video may be AI-generated. Record the actual part and the problem with your phone or camera, then upload the original recording.",
        );
      const sorted = [...scores].sort((x, y) => x - y);
      return Response.json({
        token: signFrames(
          { u: user, i: item, n: unit, h: hash },
          sorted[Math.floor(sorted.length / 2)],
        ),
      });
    }
    if (body.file instanceof File) {
      const allowed = admin
        ? record?.status === "submitted"
          ? ["label"]
          : []
        : record
          ? ["odometer", "part", "video"]
          : ["baseline"];
      const kind = String(body.kind) as Kind;
      if (
        !allowed.includes(kind) ||
        !(kind in kinds) ||
        (!admin && body.consent !== "yes")
      )
        return unavailable();
      return await upload(
        body.file,
        kind,
        user,
        item,
        unit,
        body.stage === "tail",
        typeof body.tail === "string" ? body.tail : undefined,
        /^\d{1,7}$/.test(String(body.km ?? "")) ? Number(body.km) : undefined,
        typeof body.screen === "string" ? body.screen : undefined,
      );
    }
    const db = createAdminClient();
    let result;
    if (admin && record) {
      const next = z
        .enum(["approved", "inspection", "received", "shipped", "completed"])
        .parse(body.next);
      if (!actions[record.status as Status]?.[next]) return unavailable();
      const patch: Record<string, unknown> = {
        actor: user,
        status: next,
        note: z.string().trim().max(600).parse(body.note),
      };
      const tracking = z.string().trim().min(3).max(120);
      if (next === "inspection") {
        // Same label as returns, made for this claim. Tracking is optional.
        const made = await createWarrantyLabel(record.id, user);
        patch.label = made.id;
        patch.inbound = String(body.tracking ?? "").trim()
          ? tracking.parse(body.tracking)
          : made.ref;
      }
      if (next === "shipped") patch.outbound = tracking.parse(body.tracking);
      result = await db
        .from("warranties")
        .update(patch)
        .eq("id", record.id)
        .eq("status", record.status)
        .select("id,status")
        .single();
    } else if (record) {
      const data = claim.parse(body);
      const dateError = installationError(data.installed, state.delivered);
      if (dateError) return fail(dateError);
      if (data.km < record.baseline_km)
        return fail(
          "The current reading is below registration mileage. Contact support if the odometer changed.",
        );
      result = await db
        .from("warranties")
        .update({
          actor: user,
          status: "submitted",
          claim_km: data.km,
          issue: "Installed " + data.installed + "\n" + data.issue,
          part: data.part,
          odometer: data.odometer,
          video: data.video,
        })
        .eq("id", record.id)
        .eq("owner_id", user)
        .eq("status", "registered")
        .select("id,status")
        .single();
    } else {
      result = await db
        .from("warranties")
        .insert({
          actor: user,
          owner_id: user,
          order_id: order,
          item_id: item,
          unit,
          vehicle: vehicle.parse(body),
          baseline_km: km.parse(body.km),
          baseline: uuid.parse(body.baseline),
        })
        .select("id,status")
        .single();
    }
    if (result.error || !result.data?.id || !result.data.status)
      return fail(
        "Couldn’t save this update. Check the registration deadline and refresh before trying again.",
        409,
      );
    // Only schedule the event committed by this successful transition.
    const { id, status } = result.data;
    after(async () => {
      await flushWarranty(id, status);
    });
    return Response.json({ id });
  } catch (e) {
    if (e instanceof InputError) return fail(e.message);
    if (e instanceof z.ZodError)
      return fail(
        "Please check " + e.issues[0].path.join(" ") + " and try again.",
      );
    console.error(
      "Warranty request failed",
      e instanceof Error ? e.name : "unknown",
    );
    return fail(
      "Verification or storage is temporarily unavailable. Retry or contact support.",
      503,
    );
  }
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const id = uuid.safeParse(params.get("id"));
  const kind = params.get("kind") as Kind;
  if (!id.success || !Object.hasOwn(kinds, kind))
    return fail("Unavailable", 404);
  const admin = params.get("admin") === "1";
  const user = await actor(admin);
  if (!user || (!admin && kind !== "label"))
    return fail("Sign in required", 403);
  const db = createAdminClient();
  const { data: r } = await db
    .from("warranties")
    .select("*")
    .eq("id", id.data)
    .maybeSingle();
  if (!r || (!admin && r.owner_id !== user) || !r[kind])
    return fail("Unavailable", 404);
  const { data: file } = await db
    .from("warranty_files")
    .select("mime")
    .eq("id", r[kind])
    .eq("kind", kind)
    .eq("ready", true)
    .eq("attached", true)
    .maybeSingle();
  if (!file) return fail("Unavailable", 404);
  if (kind === "video") {
    // Serve playback and byte-range requests directly from private storage.
    const { data: link } = await db.storage
      .from(bucket)
      .createSignedUrl(r[kind], 300);
    if (!link) return fail("Unavailable", 404);
    return new Response(null, {
      status: 307,
      headers: {
        Location: link.signedUrl,
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  }
  const { data } = await db.storage.from(bucket).download(r[kind]);
  if (!data) return fail("Unavailable", 404);
  return new Response(data, {
    headers: {
      "Content-Type": file.mime,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Content-Disposition":
        kind === "label"
          ? 'attachment; filename="warranty-inspection-label.pdf"'
          : "inline",
    },
  });
}
