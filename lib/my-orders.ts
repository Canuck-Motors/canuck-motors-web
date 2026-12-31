import "server-only";
import { createClient } from "@/lib/supabase/server";
import { deliveryCarrierLabel } from "@/lib/delivery-carrier";
import { trackingUrlFor } from "@/lib/tracking";
import type { MyOrder } from "@/lib/axel-help";

const day = (value: unknown) => {
  if (!value) return null;
  const text = String(value);
  // A plain date has no time zone: noon keeps it on the same day
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T12:00:00-08:00` : text);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "America/Vancouver" });
};

const WORDS: Record<string, [string, MyOrder["stage"]]> = {
  pending: ["Payment not finished", "unpaid"],
  payment_pending: ["Payment not finished", "unpaid"],
  paid: ["Paid, we're getting it ready", "preparing"],
  processing: ["Being prepared", "preparing"],
  packed: ["Packed, ready to go", "preparing"],
  ready_to_ship: ["Waiting for the carrier", "preparing"],
  shipped: ["On its way", "moving"],
  out_for_delivery: ["Out for delivery today", "moving"],
  delivered: ["Delivered", "delivered"],
  cancellation_requested: ["Cancellation requested", "closed"],
  cancelled: ["Cancelled", "closed"],
  refunded: ["Refunded", "closed"],
};

// The signed-in customer's latest orders, in plain words. null = not signed in.
// Same rules for cancelling and returning as app/account/orders/[id]/page.tsx.
export async function myOrders(): Promise<MyOrder[] | null> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data: profile } = await supabase.from("users").select("id").eq("auth_user_id", auth.user.id).maybeSingle();
  if (!profile) return [];
  const { data: orders, error } = await supabase
    .from("orders")
    .select("id, order_number, status, fulfillment_status, payment_status, created_on, placed_on, delivered_on, return_window_ends_on, delivery_method, shipments(carrier, tracking_number, tracking_url, estimated_delivery, created_on)")
    .eq("user_id", profile.id)
    .order("created_on", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);

  return (orders ?? []).map((o) => {
    const status = String(o.status);
    const delivered = o.fulfillment_status === "delivered";
    const [words, stage] = delivered && WORDS[status]?.[1] !== "closed" ? WORDS.delivered : WORDS[status] ?? [status.replaceAll("_", " "), "closed" as const];
    const ship = [...(o.shipments ?? [])].sort((a, b) => String(b.created_on).localeCompare(String(a.created_on)))[0];
    const sameDay = o.delivery_method === "uber";
    const deadline = o.return_window_ends_on
      ? new Date(o.return_window_ends_on).getTime()
      : delivered && o.delivered_on ? new Date(o.delivered_on).getTime() + 30 * 86400000 : 0;
    const url = ship?.tracking_url || (ship?.carrier && ship.tracking_number ? trackingUrlFor(ship.carrier, ship.tracking_number) : null);
    return {
      number: String(o.order_number),
      url: `/account/orders/${o.id}`,
      placed: day(o.placed_on || o.created_on),
      status: words,
      stage,
      sameDay,
      carrier: ship ? deliveryCarrierLabel({ carrier: ship.carrier, deliveryMethod: o.delivery_method }) : sameDay ? "Uber same-day courier" : null,
      tracking: ship?.tracking_number || null,
      trackingUrl: url && /^https:\/\/[^\s()]+$/.test(url) ? url : null,
      expected: day(ship?.estimated_delivery),
      delivered: delivered ? day(o.delivered_on) : null,
      canCancel:
        !sameDay && ["paid", "processing", "packed"].includes(status) &&
        ["unfulfilled", "processing", "packed"].includes(String(o.fulfillment_status)) && o.payment_status !== "refunded",
      returnUntil: !sameDay && delivered && stage === "delivered" && deadline >= Date.now() ? day(new Date(deadline).toISOString()) : null,
    };
  });
}
