"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createStripeRefund } from "@/lib/stripe";
import { emailOrderEvent, emailReturnSubmitted } from "@/lib/order-status-email";

const UBER_LOCKED_MESSAGE =
  "Uber same-day delivery orders cannot be cancelled, returned or exchanged. Questions? Email contactus@canuckmotors.ca or call 604-445-0147.";

// Uber same-day delivery orders are final sale: no cancellation, return or exchange.
async function assertNotUberOrder(orderId: string, userAuthId: string) {
  const admin = createAdminClient();
  const { data: profile } = await admin.from("users").select("id").eq("auth_user_id", userAuthId).maybeSingle();
  const { data: order } = await admin
    .from("orders")
    .select("delivery_method, user_id")
    .eq("id", orderId)
    .maybeSingle();
  if (!order || !profile || order.user_id !== profile.id) return; // the cancel RPC rejects this itself
  if (order.delivery_method === "uber") throw new Error(UBER_LOCKED_MESSAGE);
}

export async function requestCancellation(orderId: string, reason: string) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();

  if (!auth.user) {
    redirect("/login");
  }
  await assertNotUberOrder(orderId, auth.user.id);

  const { data: result, error } = await supabase.rpc("request_order_cancellation", {
    p_order_id: orderId,
    p_reason: reason,
  });

  if (error) {
    throw new Error(error.message);
  }

  if (result === "refund_required") {
    const admin = createAdminClient();

    const { data: prepared, error: prepareError } = await admin.rpc(
      "prepare_customer_cancellation_refund",
      { p_order_id: orderId }
    );

    if (prepareError) {
      throw new Error(prepareError.message);
    }

    const refund = prepared?.[0];

    if (refund) {
      try {
        const stripeRefund = await createStripeRefund({
          paymentIntentId: refund.payment_intent_id,
          amountCents: Math.round(Number(refund.amount) * 100),
          idempotencyKey: refund.idempotency_key,
          refundId: refund.refund_id,
          orderId,
        });

        const { error: finalizeError } = await admin.rpc("finalize_refund", {
          p_refund_id: refund.refund_id,
          p_stripe_refund_id: stripeRefund.id,
          p_succeeded: true,
          p_failure_reason: null,
        });

        if (finalizeError) {
          throw new Error(finalizeError.message);
        }
      } catch (refundError) {
        await admin.rpc("finalize_refund", {
          p_refund_id: refund.refund_id,
          p_stripe_refund_id: null,
          p_succeeded: false,
          p_failure_reason:
            refundError instanceof Error ? refundError.message : "Refund failed",
        });
        // The cancellation itself is saved. The failed refund is recorded so staff
        // can retry it (Admin > Payments), instead of showing the customer a crash.
        console.error("Cancellation refund failed:", refundError);
      }
    }
  }

  console.log("Cancellation email:", await emailOrderEvent(orderId, "cancelled"));
  revalidatePath(`/account/orders/${orderId}`);
  revalidatePath("/account/orders");
}

// Cancel ONE item of a paid order (before it ships). Refunds just that item.
export async function cancelOrderItem(orderId: string, orderItemId: number, reason: string) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  await assertNotUberOrder(orderId, auth.user.id);

  const { data: prepared, error } = await supabase.rpc("prepare_item_cancellation", {
    p_order_item_id: orderItemId,
    p_reason: reason,
  });
  if (error) {
    const m = error.message;
    throw new Error(
      /prepare_item_cancellation|schema cache/.test(m)
        ? "Item cancellation is not set up yet. Run database/item_cancellation.sql."
        : /item_already_cancelled/.test(m)
          ? "This item was already cancelled."
          : /order_already_in_delivery_flow/.test(m)
            ? "This order is already being delivered, so items can no longer be cancelled."
            : /order_not_paid|order_not_cancellable/.test(m)
              ? "This order cannot be changed right now."
              : m
    );
  }

  const row = prepared?.[0];
  if (!row) throw new Error("Unable to cancel this item.");

  // Only one item left: cancel the whole order instead.
  if (row.action === "cancel_order") {
    await requestCancellation(orderId, reason || "Customer cancelled the last item");
    return;
  }

  const admin = createAdminClient();
  try {
    const stripeRefund = await createStripeRefund({
      paymentIntentId: row.payment_intent_id,
      amountCents: Math.round(Number(row.amount) * 100),
      idempotencyKey: row.idempotency_key,
      refundId: row.refund_id,
      orderId,
    });

    const { error: finalizeError } = await admin.rpc("finalize_item_cancellation", {
      p_refund_id: row.refund_id,
      p_stripe_refund_id: stripeRefund.id,
      p_succeeded: true,
      p_failure_reason: null,
    });
    if (finalizeError) throw new Error(finalizeError.message);
  } catch (refundError) {
    await admin.rpc("finalize_item_cancellation", {
      p_refund_id: row.refund_id,
      p_stripe_refund_id: null,
      p_succeeded: false,
      p_failure_reason: refundError instanceof Error ? refundError.message : "Refund failed",
    });
    console.error("Item cancellation refund failed:", refundError);
    throw new Error("The refund could not be completed, so the item was not cancelled. Please try again or contact support.");
  }

  console.log("Item cancellation email:", await emailOrderEvent(orderId, "item_cancelled", { amount: Number(row.amount) }));
  revalidatePath(`/account/orders/${orderId}`);
  revalidatePath("/account/orders");
  revalidatePath("/admin/orders");
}

export async function requestReturnOrExchange(input: {
  orderId: string;
  requestType: "return" | "exchange";
  reasonCode: string;
  reasonText: string;
  items: Array<{
    order_item_id: number;
    quantity: number;
    replacement_product_id?: number | null;
  }>;
}) {
  const allowedReasons = new Set([
    "damaged",
    "wrong_item",
    "not_compatible",
    "defective",
    "changed_mind",
    "other",
  ]);

  if (!["return", "exchange"].includes(input.requestType)) {
    throw new Error("Invalid return request type.");
  }

  if (!allowedReasons.has(input.reasonCode)) {
    throw new Error("Please select a valid return reason.");
  }

  if (input.reasonText.length > 2000) {
    throw new Error("Additional details must be 2,000 characters or fewer.");
  }

  if (!input.items.length || input.items.length > 20) {
    throw new Error("Choose between 1 and 20 items.");
  }

  const seen = new Set<number>();
  for (const item of input.items) {
    if (
      !Number.isInteger(item.order_item_id) ||
      item.order_item_id <= 0 ||
      !Number.isInteger(item.quantity) ||
      item.quantity <= 0 ||
      seen.has(item.order_item_id)
    ) {
      throw new Error("Return items contain an invalid or duplicate quantity.");
    }
    seen.add(item.order_item_id);

    if (
      item.replacement_product_id != null &&
      (!Number.isInteger(item.replacement_product_id) ||
        item.replacement_product_id <= 0)
    ) {
      throw new Error("Invalid replacement product.");
    }
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();

  if (!auth.user) {
    redirect("/login");
  }

  await assertNotUberOrder(input.orderId, auth.user.id);

  // One return per item: block a new request for quantity that is already being returned.
  {
    const admin = createAdminClient();
    const { data: open } = await admin
      .from("return_request_items")
      .select("order_item_id, quantity, return_requests!inner(order_id, status)")
      .eq("return_requests.order_id", input.orderId)
      .not("return_requests.status", "in", '("rejected","cancelled")');
    const { data: oi } = await admin
      .from("order_items")
      .select("id, quantity")
      .eq("order_id", input.orderId)
      .in("id", input.items.map((i) => i.order_item_id));
    const already = new Map<number, number>();
    for (const r of open ?? []) {
      already.set(Number(r.order_item_id), (already.get(Number(r.order_item_id)) ?? 0) + Number(r.quantity));
    }
    const qtyBy = new Map((oi ?? []).map((r) => [Number(r.id), Number(r.quantity)]));
    for (const item of input.items) {
      const left = (qtyBy.get(item.order_item_id) ?? 0) - (already.get(item.order_item_id) ?? 0);
      if (item.quantity > left) {
        throw new Error("A return has already been requested for this item.");
      }
    }
  }

  const { error } = await supabase.rpc("create_return_request", {
    p_order_id: input.orderId,
    p_request_type: input.requestType,
    p_reason_code: input.reasonCode,
    p_reason_text: input.reasonText,
    p_items: input.items,
  });

  if (error) {
    throw new Error(error.message);
  }

  // The request that was just created (newest one for this order)
  const { data: created } = await createAdminClient()
    .from("return_requests")
    .select("id")
    .eq("order_id", input.orderId)
    .order("requested_on", { ascending: false })
    .limit(1)
    .maybeSingle();
  console.log("Return submitted email:", await emailReturnSubmitted({ ...input, requestId: created?.id ? String(created.id) : null }));

  revalidatePath(`/account/orders/${input.orderId}`);
  revalidatePath("/account/orders");
}


// The customer changed their mind (or pressed Return by mistake): withdraw a return before the part is on its way back.
export async function cancelReturnRequest(orderId: string, requestId: string) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data: profile } = await supabase.from("users").select("id").eq("auth_user_id", auth.user.id).maybeSingle();
  if (!profile) throw new Error("Customer profile is unavailable.");

  const admin = createAdminClient();
  const { data: order } = await admin.from("orders").select("id, user_id").eq("id", orderId).maybeSingle();
  if (!order || order.user_id !== profile.id) throw new Error("Order not found.");

  const { data: request } = await admin
    .from("return_requests")
    .select("id, status, amazon_rma_id, return_tracking_number")
    .eq("id", requestId)
    .eq("order_id", orderId)
    .maybeSingle();
  if (!request) throw new Error("Return request not found.");

  if (!["requested", "under_review", "approved"].includes(String(request.status)) || request.amazon_rma_id || request.return_tracking_number) {
    throw new Error("This return can no longer be cancelled online. Email contactus@canuckmotors.ca or call 604-445-0147.");
  }

  const { error } = await admin
    .from("return_requests")
    .update({ status: "cancelled", updated_on: new Date().toISOString() })
    .eq("id", requestId);
  if (error) throw new Error(error.message);

  try {
    await admin.rpc("admin_log_return_activity", {
      p_request_id: requestId,
      p_action: "status",
      p_detail: "Customer cancelled this return request",
    });
  } catch {
    // history is optional
  }

  revalidatePath(`/account/orders/${orderId}`);
  revalidatePath("/account/orders");
  revalidatePath("/admin/returns");
}
