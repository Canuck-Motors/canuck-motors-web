import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl, brandedEmail } from "@/lib/email-template";
import { sendAppEmail } from "@/lib/email";
import { stages, week, type Status } from "./warranty-model";
import { bucket, enabled, invitation } from "./warranty";

export async function flushWarranty(id?: string, status?: Status) {
  const db = createAdminClient();
  let q = db
    .from("warranty_events")
    .select("*")
    .or("staff_sent.eq.false,customer_sent.eq.false")
    .lte("retry_at", new Date().toISOString())
    .order("created_at")
    .limit(12);
  if (id) q = q.eq("warranty_id", id);
  if (status) q = q.eq("status", status);
  const { data: events, error } = await q;
  if (error) {
    console.error("Warranty queue unavailable");
    return;
  }
  for (const event of events ?? []) {
    const { data: locked } = await db
      .from("warranty_events")
      .update({ retry_at: new Date(Date.now() + 300000).toISOString() })
      .eq("id", event.id)
      .eq("retry_at", event.retry_at)
      .select("*")
      .maybeSingle();
    if (!locked) continue;
    const { data: r } = await db
      .from("warranties")
      .select(
        "*,orders(order_number,customer_email),order_items(product_name,sku)",
      )
      .eq("id", event.warranty_id)
      .single();
    if (!r) continue;
    const [title, message] = stages[event.status as Status];
    const number = r.orders.order_number;
    const part =
      r.order_items.product_name +
      " · " +
      r.order_items.sku +
      " · Unit " +
      r.unit;
    const tracking =
      event.status === "inspection"
        ? r.inbound
        : event.status === "shipped"
          ? r.outbound
          : null;
    const note = r.status === event.status ? r.note : null;
    for (const staff of [false, true]) {
      const key = staff ? "staff_sent" : "customer_sent";
      if (locked[key]) continue;
      const to = staff
        ? process.env.RETURNS_NOTIFY_EMAIL?.trim() || "returns@canuckmotors.ca"
        : r.orders.customer_email;
      if (!to) continue;
      const url =
        siteUrl() +
        (staff
          ? "/admin/warranties?order=" + encodeURIComponent(number)
          : "/account/orders/" + r.order_id + "/warranty");
      const body = staff
        ? "Warranty update for " +
          part +
          ". Open the admin review for details and next steps."
        : message;
      const lines = [
        body,
        tracking ? (event.status === "inspection" ? "Claim reference: " : "Express tracking: ") + tracking : "",
        note || "",
      ].filter(Boolean);
      try {
        await sendAppEmail({
          department: staff ? "orders" : "returns",
          to,
          subject: "Warranty · " + title + " · Order " + number,
          text: ["Order " + number, part, title, ...lines, url].join("\n\n"),
          html: brandedEmail({
            preheader: title + " · Order " + number,
            title,
            blocks: [
              {
                type: "rows",
                rows: [
                  ["Order", number],
                  ["Part", part],
                ],
              },
              ...lines.map((text) => ({ type: "text" as const, text })),
              ...(!staff && event.status === "inspection"
                ? [
                    {
                      type: "button" as const,
                      label: "Download your label",
                      url:
                        siteUrl() +
                        "/api/warranty?id=" +
                        event.warranty_id +
                        "&kind=label",
                    },
                  ]
                : []),
              {
                type: "button",
                label: staff ? "Open warranty review" : "View warranty",
                url,
              },
            ],
          }),
        });
        await db
          .from("warranty_events")
          .update({ [key]: true })
          .eq("id", event.id);
      } catch {
        console.error("Warranty notification pending", event.id, key);
      }
    }
  }
}

export async function warrantyMaintenance() {
  const db = createAdminClient();
  const { data: abandoned } = await db
    .from("warranty_files")
    .select("id")
    .eq("attached", false)
    .lt("created_at", new Date(Date.now() - 7200000).toISOString())
    .limit(500);
  if (abandoned?.length) {
    const ids = abandoned.map((f) => f.id);
    const { error } = await db.storage.from(bucket).remove(ids);
    if (!error)
      await db
        .from("warranty_files")
        .delete()
        .eq("attached", false)
        .in("id", ids);
  }
  await flushWarranty();
  // Automated carrier updates can bypass the manual order-status email.
  if (!enabled()) return;
  const { data: deliveries } = await db
    .from("warranty_deliveries")
    .select("order_id")
    .is("invited_at", null)
    .gt("delivered_at", new Date(Date.now() - week).toISOString())
    .lt("delivered_at", new Date(Date.now() - 60000).toISOString())
    .order("delivered_at")
    .limit(30);
  for (const d of deliveries ?? []) await carrierInvitation(d.order_id);
}

// Deduplicate carrier webhook retries. A failed send releases the invitation for cron.
export async function carrierInvitation(orderId: string) {
  if (!enabled() || !(await invitation(orderId))) return;
  const db = createAdminClient();
  const now = new Date().toISOString();
  const { data: slot } = await db
    .from("warranty_deliveries")
    .update({ invited_at: now })
    .eq("order_id", orderId)
    .is("invited_at", null)
    .select("order_id")
    .maybeSingle();
  if (!slot) return;
  try {
    const { emailOrderEvent } = await import("@/lib/order-status-email");
    const result = await emailOrderEvent(orderId, "delivered");
    if (result.startsWith("Customer emailed")) return;
  } catch {
    console.error("Delivery reminder pending");
  }
  await db
    .from("warranty_deliveries")
    .update({ invited_at: null })
    .eq("order_id", orderId)
    .eq("invited_at", now);
}
