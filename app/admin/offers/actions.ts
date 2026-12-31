"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generatePromos } from "@/lib/promo-ai";
import { bannerPercents, liveClash, offerName, parseContent, safeLink, THEME_KEYS, type ThemeKey, type PromoContent } from "@/lib/promo";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function isAdmin() {
  const supabase = await createClient();
  const { data: role } = await supabase.rpc("current_user_staff_role");
  return role === "admin";
}
const denied = { ok: false as const, error: "Only admins can manage offers." };

const dbError = (message: string) =>
  /discount_percent/.test(message) ? "Run database/promo_discount.sql in the Supabase SQL editor first." :
  /promotions|schema cache/.test(message) ? "Run database/promotions.sql in the Supabase SQL editor first." : message;

function refresh() {
  updateTag("promo");
  revalidatePath("/", "layout"); // the offer bar, footer and chat are part of every page
}

export async function generateOffers(prompt: string, shown: { headline: string; theme: string }[]): Promise<Result<PromoContent[]>> {
  if (!(await isAdmin())) return denied;
  const clean = String(prompt ?? "").trim().slice(0, 600);
  if (clean.length < 5) return { ok: false, error: "Describe the offer first." };
  const recent = (Array.isArray(shown) ? shown : []).slice(-20);
  try {
    const options = await generatePromos(clean, {
      headlines: recent.map((s) => String(s?.headline ?? "").slice(0, 60)).filter(Boolean),
      themes: recent.map((s) => s?.theme).filter((k): k is ThemeKey => THEME_KEYS.includes(k as ThemeKey)),
    });
    return options.length
      ? { ok: true, data: options }
      : { ok: false, error: "The AI's banners didn't match your offer, even after a second try. Write the event and the discount as a number, like \"Halloween, 13% off every part\", and try again." };
  } catch (e) {
    console.error("Offer generation failed:", e);
    return { ok: false, error: "The AI could not write the banners right now. Please try again, or check the AI status on the Overview page." };
  }
}

export type OfferInput = {
  id: number | null;
  content: PromoContent;
  link: string;
  show_sign: boolean;
  show_home: boolean;
  discount_percent: number | null;
  starts_at: string;
  ends_at: string;
};

/** Puts an offer live. Only one runs at a time, so the one running now is stopped. Returns the names of the stopped offers. */
export async function saveOffer(input: OfferInput): Promise<Result<string[]>> {
  if (!(await isAdmin())) return denied;
  const content = parseContent(input.content);
  if (!content) return { ok: false, error: "Fill in the headline, button and big sign text, and keep every text within its limit." };
  const link = safeLink(input.link);
  if (!link) return { ok: false, error: "The link must be a page on this site, like /products." };
  const discount = input.discount_percent;
  if (discount !== null && !(Number.isInteger(discount) && discount >= 1 && discount <= 90)) {
    return { ok: false, error: "The checkout discount must be a whole number from 1 to 90, or empty." };
  }
  const promised = bannerPercents(content);
  if (promised.some((p) => p !== discount)) {
    return { ok: false, error: `The banner says ${promised.map((p) => `${p}%`).join(" and ")} but the checkout discount is ${discount ? `${discount}%` : "empty"}. Make them match.` };
  }
  const starts = new Date(input.starts_at);
  const ends = new Date(input.ends_at);
  if (Number.isNaN(starts.getTime()) || Number.isNaN(ends.getTime())) return { ok: false, error: "Choose a start and end time." };
  if (ends <= starts) return { ok: false, error: "The end must be after the start." };
  if (ends.getTime() <= Date.now()) return { ok: false, error: "That end time has already passed." };

  const row = {
    content,
    link,
    show_sign: input.show_sign === true,
    show_home: input.show_home === true,
    discount_percent: discount,
    starts_at: starts.toISOString(),
    ends_at: ends.toISOString(),
    status: "live",
    updated_at: new Date().toISOString(),
  };
  const db = createAdminClient();
  const now = new Date();
  const { data: live, error: liveError } = await db.from("promotions").select("id, content, starts_at, ends_at").eq("status", "live").gt("ends_at", now.toISOString());
  if (liveError) return { ok: false, error: dbError(liveError.message) };
  const { replace, blocked } = liveClash(row, (live ?? []).filter((o) => Number(o.id) !== input.id), now.getTime());
  if (blocked) return { ok: false, error: `${offerName(blocked.content)} is already set for some of those dates, and only one offer can be live at a time. Change the dates, or stop ${offerName(blocked.content)} first.` };

  const table = db.from("promotions");
  const { data, error } = await (input.id ? table.update(row).eq("id", input.id) : table.insert(row)).select("id").maybeSingle();
  if (error) return { ok: false, error: dbError(error.message) };
  if (!data) return { ok: false, error: "That offer no longer exists." };
  if (replace.length) {
    const { error: stopError } = await db.from("promotions").update({ status: "draft", updated_at: now.toISOString() }).in("id", replace.map((o) => o.id));
    if (stopError) {
      refresh();
      return { ok: false, error: "The offer is live, but the old one could not be stopped. Press Stop on the old one." };
    }
  }
  refresh();
  return { ok: true, data: replace.map((o) => offerName(o.content)) };
}

export async function stopOffer(id: number): Promise<Result<null>> {
  if (!(await isAdmin())) return denied;
  const { error } = await createAdminClient().from("promotions").update({ status: "draft", updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: dbError(error.message) };
  refresh();
  return { ok: true, data: null };
}

// "draft" in the database means stopped. Only stopped offers can be deleted, so a running offer can't disappear by accident
export async function deleteOffer(id: number): Promise<Result<null>> {
  if (!(await isAdmin())) return denied;
  const { error } = await createAdminClient().from("promotions").delete().eq("id", id).eq("status", "draft");
  if (error) return { ok: false, error: dbError(error.message) };
  refresh();
  return { ok: true, data: null };
}
