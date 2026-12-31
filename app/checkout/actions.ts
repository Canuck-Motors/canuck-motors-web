"use server";

import { isAmazonRedirectOn, isUberEnabled } from "@/lib/fulfillment-mode";
import { headers } from "next/headers";
import { checkoutOrigin } from "@/lib/checkout-origin";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createStripeCheckoutSession, createStripeCoupon, createStripeCustomer, expireStripeCheckoutSession, stripeTaxEnabled } from "@/lib/stripe";
import { imageUrl, isVideo } from "@/lib/product-images";
import { getUberQuote } from "@/lib/uber-direct";
import {
  quoteStandardForCart,
  isPostalCode,
  provinceMatchesPostal,
  PROVINCE_CODES,
  formatPostal,
  type ShippingQuote,
  type ShipTo,
} from "@/lib/standard-shipping";
import { getLiveDiscount } from "@/lib/promo-store";
import type { Discount } from "@/lib/promo";
import { copyGstToOrder } from "@/lib/customer-gst";
import { CLOSED_CATEGORY_MESSAGE, closedCartItems } from "@/lib/closed-cart";

export async function beginCheckout(formData: FormData) {
  if (await isAmazonRedirectOn()) {
    redirect(`/cart?checkout_error=${encodeURIComponent("Checkout is turned off. Please buy on Amazon.")}`);
  }
  if (formData.get("fit_confirmed") !== "yes") {
    redirect(
      `/cart?checkout_error=${encodeURIComponent("Please confirm that the parts fit your vehicle.")}`
    );
  }

  const wantsUber = formData.get("delivery_method") === "uber";
  const field = (k: string) => String(formData.get(`u_${k}`) ?? "").trim();
  const uberDropoff = {
    name: field("name"),
    phone: field("phone"),
    street: field("street"),
    city: field("city"),
    state: field("state"),
    zip: field("zip"),
  };
  let uberQuote: { id: string; feeCents: number } | null = null;

  if (wantsUber) {
    if (!(await isUberEnabled())) {
      redirect(`/cart?checkout_error=${encodeURIComponent("Uber same-day delivery is switched off right now. Please choose another delivery option.")}`);
    }
    if (!uberDropoff.name || !uberDropoff.phone || !uberDropoff.street || !uberDropoff.city || !uberDropoff.state || !uberDropoff.zip) {
      redirect(`/cart?checkout_error=${encodeURIComponent("Please fill in the Uber delivery name, phone and address.")}`);
    }
    if (!["vancouver", "burnaby", "richmond"].includes(uberDropoff.city.toLowerCase())) {
      redirect(`/cart?checkout_error=${encodeURIComponent("Uber same-day delivery is only available in Vancouver, Burnaby and Richmond.")}`);
    }
    try {
      // Price is always re-checked on the server, never trusted from the browser.
      const q = await getUberQuote(uberDropoff);
      uberQuote = { id: q.id, feeCents: q.feeCents };
    } catch {
      redirect(
        `/cart?checkout_error=${encodeURIComponent("Uber same-day delivery isn't available for that address right now. Please choose standard shipping.")}`
      );
    }
  }

  const supabase = await createClient();

  const { data: authData, error: authError } = await supabase.auth.getUser();

  if (authError || !authData.user) {
    redirect("/login");
  }

  if (wantsUber) {
    // Same rule as the cart: Uber is only for accounts with a Vancouver or Burnaby address.
    const { data: prof } = await supabase
      .from("users")
      .select("shipping_address")
      .eq("auth_user_id", authData.user.id)
      .maybeSingle();
    const acctCity = String((prof?.shipping_address as { city?: string } | null)?.city ?? "").trim().toLowerCase();
    if (!["vancouver", "burnaby", "richmond"].includes(acctCity)) {
      redirect(`/cart?checkout_error=${encodeURIComponent("Uber same-day delivery is only available for Vancouver, Burnaby and Richmond accounts.")}`);
    }
  }

  // Standard shipping: price comes from our own rate table, recomputed here from the real cart.
  let stdQuote: Extract<ShippingQuote, { ok: true }> | null = null;
  let shipTo: ShipTo | null = null;
  if (!wantsUber) {
    const fail = (m: string): never => redirect(`/cart?checkout_error=${encodeURIComponent(m)}`);
    const clean = (k: string, max = 120) => String(formData.get(k) ?? "").trim().slice(0, max);
    if (clean("s_mode") === "other") {
      const postal = clean("s_postal", 10);
      shipTo = {
        name: clean("s_name", 80),
        line1: clean("s_line1"),
        line2: clean("s_line2"),
        city: clean("s_city", 80),
        province: clean("s_province", 2).toUpperCase(),
        postal_code: formatPostal(postal),
        country: "CA",
      };
      if (!shipTo.name || !shipTo.line1 || !shipTo.city || !shipTo.province || !postal) {
        fail("Please fill in the name, street, city, province and postal code for the delivery address.");
      }
      if (!PROVINCE_CODES.includes(shipTo.province)) fail("Please choose a province for the delivery address.");
      if (!isPostalCode(postal)) fail("Postal code should look like M5V 2T6.");
      if (!provinceMatchesPostal(shipTo.province, postal)) fail("That postal code doesn't match the province you chose.");
    } else {
      // Saved account address, read on the server (never trusted from the browser).
      const { data: prof } = await supabase
        .from("users")
        .select("first_name, last_name, shipping_address")
        .eq("auth_user_id", authData.user.id)
        .maybeSingle();
      const a = (prof?.shipping_address ?? {}) as Record<string, string | null>;
      if (!a.line1 || !a.city || !a.province || !a.postal_code) {
        fail("Please add your delivery address in My Account, or choose a different location.");
      }
      shipTo = {
        name: String(a.name || [prof?.first_name, prof?.last_name].filter(Boolean).join(" ")),
        line1: String(a.line1),
        line2: String(a.line2 ?? ""),
        city: String(a.city),
        province: String(a.province),
        postal_code: formatPostal(String(a.postal_code)),
        country: "CA",
      };
    }
    const q = await quoteStandardForCart(supabase, authData.user.id, shipTo!.postal_code);
    if (!q.ok) fail(q.message);
    stdQuote = q as Extract<ShippingQuote, { ok: true }>;
  }

  // Parts from a category the admin closed must be removed from the cart first.
  {
    const { data: me } = await supabase.from("users").select("id").eq("auth_user_id", authData.user.id).maybeSingle();
    const { data: activeCart } = me
      ? await supabase.from("carts").select("id").eq("user_id", me.id).eq("status", "active").maybeSingle()
      : { data: null };
    if (activeCart && (await closedCartItems(supabase, activeCart.id)).length) {
      redirect(`/cart?checkout_error=${encodeURIComponent(CLOSED_CATEGORY_MESSAGE)}`);
    }
  }

  // The offer started, changed or ended since the cart was opened: show the new total before paying.
  const live = await getLiveDiscount();
  if (Number(formData.get("offer_percent") ?? 0) !== (live?.percent ?? 0)) {
    redirect(
      `/cart?checkout_error=${encodeURIComponent(live ? `The ${live.name} discount is now ${live.percent}%. Please check your new total.` : "The offer has ended, so your total has changed. Please check it and try again.")}`
    );
  }

  const returnOrigin = checkoutOrigin((await headers()).get("origin"), process.env);
  const { data: prepared, error: prepareError } = await supabase.rpc(
    "prepare_checkout_order"
  );

  if (prepareError || !prepared?.[0]) {
    const message = prepareError?.message || "Unable to prepare checkout.";
    redirect(`/cart?checkout_error=${encodeURIComponent(message)}`);
  }

  const order = prepared[0] as {
    order_id: string;
    order_number: string;
  };

  // The database prices the order with the offer running right now (or puts normal prices back).
  const admin = createAdminClient();
  const { data: applied, error: discountError } = await admin.rpc("apply_order_discount", { p_order_id: order.order_id });
  const discountMissing = discountError?.code === "PGRST202"; // database/promo_discount.sql not run yet
  if (discountError && !(discountMissing && !live)) {
    console.error("Offer could not be applied to order", order.order_id, discountError.message);
    await admin.rpc("release_checkout_order", { p_order_id: order.order_id, p_reason: "Offer could not be applied" });
    redirect(`/cart?checkout_error=${encodeURIComponent("Could not work out your discount. Please try again.")}`);
  }
  const discount = (applied ?? null) as Discount | null;

  const { data: orderRow, error: orderError } = await supabase
    .from("orders")
    .select("id, order_number, customer_email, total_amount, currency")
    .eq("id", order.order_id)
    .single();

  if (orderError || !orderRow) {
    redirect("/cart?checkout_error=Order%20could%20not%20be%20loaded");
  }

  const { data: items, error: itemsError } = await supabase
    .from("order_items")
    .select(discount ? "product_name, sku, unit_price:original_unit_price, quantity" : "product_name, sku, unit_price, quantity")
    .eq("order_id", order.order_id)
    .order("id")
    .returns<{ product_name: string; sku: string; unit_price: number; quantity: number }[]>();

  if (itemsError || !items?.length) {
    redirect("/cart?checkout_error=Order%20items%20could%20not%20be%20loaded");
  }

  // First photo of each product, so Stripe can show it next to the item.
  const photoBySku = new Map<string, string>();
  const { data: photoRows } = await supabase
    .from("products")
    .select("sku, product_images(path, sort_order)")
    .in("sku", items.map((i) => i.sku));
  for (const p of photoRows ?? []) {
    const imgs = ((Array.isArray(p.product_images) ? p.product_images : []) as {
      path: string;
      sort_order: number | null;
    }[]).filter((i) => !isVideo(i.path));
    imgs.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    if (imgs[0]) photoBySku.set(String(p.sku), imageUrl(imgs[0].path));
  }

  // For the invoice only: tax is charged the same with or without a GST number
  await copyGstToOrder(authData.user.id, orderRow.id);

  let checkoutUrl: string | null = null;

  const shippingCents = uberQuote?.feeCents ?? stdQuote?.cents ?? 0;

  if (uberQuote) {
    const { error: uberSaveError } = await admin
      .from("orders")
      .update({
        delivery_method: "uber",
        delivery_fee: uberQuote.feeCents / 100,
        delivery_phone: uberDropoff.phone,
        uber_quote_id: uberQuote.id,
        uber_dropoff: uberDropoff,
      })
      .eq("id", orderRow.id);

    if (uberSaveError) {
      await admin.rpc("release_checkout_order", {
        p_order_id: orderRow.id,
        p_reason: "Uber delivery details could not be saved",
      });
      redirect(`/cart?checkout_error=${encodeURIComponent("Could not save the delivery details. Please try again.")}`);
    }
  }

  if (stdQuote) {
    const { error: stdSaveError } = await admin
      .from("orders")
      .update({
        delivery_method: "standard",
        delivery_fee: stdQuote.cents / 100,
        shipping_zone: stdQuote.zone,
        shipping_weight_kg: stdQuote.weightKg,
        shipping_quote_postal: stdQuote.postal,
        ship_to: shipTo,
      })
      .eq("id", orderRow.id);
    if (stdSaveError) {
      await admin.rpc("release_checkout_order", {
        p_order_id: orderRow.id,
        p_reason: "Shipping charge could not be saved",
      });
      redirect(`/cart?checkout_error=${encodeURIComponent("Could not save the shipping charge. Please try again.")}`);
    }
  }

  try {
    // Stripe Tax needs the delivery address, so it goes on a Stripe customer for this checkout.
    let customerId: string | null = null;
    if (stripeTaxEnabled()) {
      const to = shipTo
        ? { line1: shipTo.line1, line2: shipTo.line2, city: shipTo.city, state: shipTo.province, postal_code: shipTo.postal_code }
        : { line1: uberDropoff.street, line2: "", city: uberDropoff.city, state: uberDropoff.state || "BC", postal_code: uberDropoff.zip };
      customerId = await createStripeCustomer({
        email: orderRow.customer_email,
        name: shipTo?.name || uberDropoff.name,
        address: to,
      });
    }

    // Stripe shows the normal prices, then the offer as its own line. The amount is exactly the
    // difference to our order total, so both sides always agree to the cent.
    const fullCents = items.reduce((t, i) => t + Math.round(Number(i.unit_price) * 100) * i.quantity, 0);
    const offCents = discount ? fullCents - Math.round(Number(orderRow.total_amount) * 100) : 0;
    const couponId = discount && offCents > 0
      ? await createStripeCoupon({ orderId: orderRow.id, amountOffCents: offCents, name: `${discount.name} (${discount.percent}% off)` })
      : null;
    const { data: earlier } = await admin
      .from("payments")
      .select("provider_checkout_session_id")
      .eq("order_id", orderRow.id)
      .eq("provider", "stripe");

    const session = await createStripeCheckoutSession({
      attempt: earlier?.length ?? 0,
      couponId,
      offerEndsAt: discount?.ends_at ?? null,
      orderId: orderRow.id,
      orderNumber: orderRow.order_number,
      customerEmail: orderRow.customer_email,
      successUrl: `${returnOrigin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${returnOrigin}/cart?checkout_cancelled=1`,
      customerId,
      delivery: uberQuote
        ? { feeCents: uberQuote.feeCents, label: "Uber same-day delivery" }
        : stdQuote
          ? { feeCents: stdQuote.cents, label: "Shipping" }
          : null,
      items: items.map((item) => ({
        name: item.product_name,
        sku: item.sku,
        unitAmountCents: Math.round(Number(item.unit_price) * 100),
        quantity: item.quantity,
        imageUrl: photoBySku.get(item.sku) ?? null,
      })),
    });

    if (!session.url) {
      throw new Error("Stripe did not return a checkout URL.");
    }

    const { error: paymentError } = await admin.from("payments").upsert(
      {
        order_id: orderRow.id,
        provider: "stripe",
        provider_checkout_session_id: session.id,
        provider_payment_intent_id: session.payment_intent ?? null,
        amount: Number(orderRow.total_amount) + shippingCents / 100,
        currency: orderRow.currency,
        status: "pending",
        updated_on: new Date().toISOString(),
      },
      { onConflict: "provider_checkout_session_id" }
    );

    if (paymentError) {
      throw new Error("Unable to record the pending payment.");
    }

    checkoutUrl = session.url;

    // Close this order's older payment pages: they may still show a price that no longer applies.
    // The webhook ignores their "expired" event because this newer session exists.
    await Promise.all(
      (earlier ?? [])
        .map((p) => p.provider_checkout_session_id as string | null)
        .filter((id): id is string => !!id && id !== session.id)
        .map((id) => expireStripeCheckoutSession(id))
    );
  } catch (error) {
    await admin.rpc("release_checkout_order", {
      p_order_id: orderRow.id,
      p_reason: "Stripe checkout session could not be created",
    });

    const message =
      error instanceof Error ? error.message : "Unable to start checkout.";

    redirect(`/cart?checkout_error=${encodeURIComponent(message)}`);
  }

  if (!checkoutUrl) {
    redirect("/cart?checkout_error=Stripe%20checkout%20URL%20was%20not%20available");
  }

  redirect(checkoutUrl);
}
