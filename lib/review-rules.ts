// Rules for product reviews, kept free of database code so they can be tested.

export type ReviewView = {
  key: string;
  source: "amazon" | "site";
  name: string;
  rating: number;
  date: string; // YYYY-MM-DD
  title: string;
  text: string;
  badge: string;
  url?: string;
};

export const TITLE_MAX = 80;
export const TEXT_MIN = 10;
export const TEXT_MAX = 1000;

export type BoughtItem = {
  cancelled_on: string | null;
  orders: { id: string; status: string | null; payment_status: string | null; fulfillment_status: string | null } | null;
};

/** Did this customer really buy the part here? "delivered" may review it, "waiting" has it on the way. */
export function purchaseState(items: BoughtItem[]): { state: "none" | "waiting" | "delivered"; orderId: string | null } {
  const good = items.filter(
    (i) =>
      i.orders &&
      !i.cancelled_on &&
      ["paid", "partially_refunded"].includes(String(i.orders.payment_status)) &&
      !["cancelled", "refunded"].includes(String(i.orders.status)),
  );
  const delivered = good.find((i) => i.orders!.fulfillment_status === "delivered");
  if (delivered) return { state: "delivered", orderId: delivered.orders!.id };
  return { state: good.length ? "waiting" : "none", orderId: null };
}

/** "Ansaf Khan" is shown as "Ansaf K." */
export function publicName(first: unknown, last: unknown): string {
  const tidy = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
  const f = tidy(first).slice(0, 40);
  const l = tidy(last);
  if (!f) return "Customer";
  return l ? `${f} ${[...l][0].toUpperCase()}.` : f;
}

export function cleanReview(input: { rating: unknown; title: unknown; text: unknown }):
  | { ok: true; rating: number; title: string | null; text: string }
  | { ok: false; error: string } {
  const rating = Number(input.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, error: "Choose from 1 to 5 stars." };
  const title = String(input.title ?? "").replace(/\s+/g, " ").trim();
  if ([...title].length > TITLE_MAX) return { ok: false, error: `Keep the headline under ${TITLE_MAX} characters.` };
  const text = String(input.text ?? "").replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const length = [...text].length;
  if (length < TEXT_MIN) return { ok: false, error: `Tell us a little more (at least ${TEXT_MIN} characters).` };
  if (length > TEXT_MAX) return { ok: false, error: `Keep your review under ${TEXT_MAX} characters.` };
  return { ok: true, rating, title: title || null, text };
}

export function summarize(reviews: { rating: number }[]) {
  const counts = [5, 4, 3, 2, 1].map((stars) => ({ stars, count: reviews.filter((r) => Math.round(r.rating) === stars).length }));
  const average = reviews.length ? Math.round((reviews.reduce((t, r) => t + r.rating, 0) / reviews.length) * 10) / 10 : 0;
  return { average, count: reviews.length, counts };
}
