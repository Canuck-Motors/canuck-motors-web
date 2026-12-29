import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { openWindow, week } from "./warranty-model";

export const bucket = "warranty-private";
export const localWarrantyPreview = process.env.NODE_ENV === "development" && !process.env.VERCEL;

export function warrantySetupIssues() {
  const issues: string[] = [];
  if (process.env.WARRANTY_ENABLED !== "true") issues.push("Set WARRANTY_ENABLED=true");
  if (!process.env.SIGHTENGINE_API_USER?.trim()) issues.push("Add SIGHTENGINE_API_USER");
  if (!process.env.SIGHTENGINE_API_SECRET?.trim()) issues.push("Add SIGHTENGINE_API_SECRET");
  if ((process.env.WARRANTY_LINK_SECRET?.trim().length ?? 0) < 32)
    issues.push("Set WARRANTY_LINK_SECRET to at least 32 characters");
  return issues;
}

export function enabled() {
  return warrantySetupIssues().length === 0;
}
export async function actor(admin = false) {
  const client = await createClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return null;
  if (admin && (await client.rpc("current_user_staff_role")).data !== "admin")
    return null;
  return user.id;
}
export type Item = {
  id: number;
  product_name: string;
  sku: string;
  quantity: number;
};
export async function orderInfo(id: string, owner?: string) {
  const db = createAdminClient();
  const { data: o, error } = await db
    .from("orders")
    .select(
      "id,user_id,order_number,status,payment_status,fulfillment_status,users!inner(auth_user_id)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (
    !o ||
    (owner &&
      (o.users as unknown as { auth_user_id: string }).auth_user_id !== owner)
  )
    return null;
  const [clock, items, records] = await Promise.all([
    db
      .from("warranty_deliveries")
      .select("delivered_at")
      .eq("order_id", id)
      .maybeSingle(),
    db
      .from("order_items")
      .select("id,product_name,sku,quantity")
      .eq("order_id", id)
      .is("cancelled_on", null),
    db
      .from("warranties")
      .select(
        "id,item_id,unit,status,vehicle,baseline_km,claim_km,registered_at,claimed_at,issue,inbound,outbound,note",
      )
      .eq("order_id", id),
  ]);
  if (clock.error || items.error || records.error)
    throw Error("Warranty lookup failed");
  const delivered = Date.parse(clock.data?.delivered_at || "");
  const eligible =
    ["paid", "partially_refunded"].includes(o.payment_status) &&
    !["cancelled", "refunded"].includes(o.status);
  const open =
    eligible &&
    o.fulfillment_status === "delivered" &&
    openWindow(delivered, Date.now());
  const units = items.data.flatMap((item: Item) =>
    Array.from({ length: item.quantity }, (_, index) => ({
      item,
      unit: index + 1,
      record: records.data.find(
        (r) => r.item_id === item.id && r.unit === index + 1,
      ),
    })),
  );
  return {
    number: o.order_number,
    open,
    eligible,
    delivered,
    units,
    invite: open && units.some((u) => !u.record),
  };
}
export async function invitation(id: string) {
  if (!enabled()) return null;
  try {
    const state = await orderInfo(id);
    if (state?.invite) return new Date(state.delivered + week).toUTCString();
  } catch {
    console.error("Warranty invitation lookup failed");
  }
  return null;
}
// A fresh claim link can be issued from the authenticated order even months later.
export function claimTicket(
  user: string,
  id: string,
  expires = Date.now() + week,
) {
  const mac = createHmac("sha256", process.env.WARRANTY_LINK_SECRET!)
    .update([user, id, expires].join("/"))
    .digest("base64url");
  return expires + "." + mac;
}
export function validTicket(token: string, user: string, id: string) {
  const expiry = Number(token.split(".")[0]);
  if (
    !Number.isSafeInteger(expiry) ||
    Date.now() >= expiry ||
    expiry > Date.now() + week
  )
    return false;
  const expected = Buffer.from(claimTicket(user, id, expiry)),
    input = Buffer.from(token);
  return expected.length === input.length && timingSafeEqual(input, expected);
}

// Warranty steps for an order, for the customer's order timeline.
export async function warrantyHistory(orderId: string) {
  const { data, error } = await createAdminClient()
    .from("warranties")
    .select(
      "unit,order_items(product_name),warranty_events(id,status,created_at)",
    )
    .eq("order_id", orderId);
  if (error) throw error;
  return (data ?? []).flatMap((w) => {
    const item = (Array.isArray(w.order_items) ? w.order_items[0] : w.order_items) as
      | { product_name: string }
      | null;
    return (w.warranty_events ?? []).map(
      (e: { id: string; status: string; created_at: string }) => ({
        id: e.id,
        status: e.status,
        at: e.created_at,
        part: (item?.product_name ?? "Part") + " · Unit " + w.unit,
      }),
    );
  });
}
