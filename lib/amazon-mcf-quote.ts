import { createAdminClient } from "@/lib/supabase/admin";
import { getAmazonAccessToken, amazonEndpoint, marketplaceId } from "@/lib/fulfillment";
import { PROVINCES_BY_LETTER, cleanPostal } from "@/lib/standard-shipping";

// When Amazon MCF fulfils orders, the customer pays exactly what Amazon charges (SP-API Fulfillment Preview).
// Returns null on any problem so the caller falls back to the rate table.
export async function amazonMcfShippingCents(
  items: { sku: string; quantity: number }[],
  postalRaw: string
): Promise<number | null> {
  // Off until the preview fee is verified against a real Amazon bill (set AMAZON_MCF_QUOTE_ENABLED=true to turn on).
  if (process.env.AMAZON_MCF_QUOTE_ENABLED !== "true") return null;
  try {
    const admin = createAdminClient();
    const { data: fs } = await admin
      .from("fulfillment_settings")
      .select("amazon_mcf_enabled, amazon_shipping_speed")
      .eq("id", 1)
      .maybeSingle();
    if (!fs?.amazon_mcf_enabled) return null;
    if (!items.length || items.some((i) => !i.sku?.trim() || !(i.quantity > 0))) return null;

    const postal = cleanPostal(postalRaw);
    const province = (PROVINCES_BY_LETTER[postal[0]] ?? [])[0];
    if (!province) return null;
    const speed = String(fs.amazon_shipping_speed || "Standard");

    const token = await getAmazonAccessToken();
    const res = await fetch(`${amazonEndpoint()}/fba/outbound/2020-07-01/fulfillmentOrders/preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-amz-access-token": token },
      body: JSON.stringify({
        marketplaceId: marketplaceId(),
        address: {
          name: "Customer",
          addressLine1: "1 Main St",
          city: "Unknown",
          stateOrRegion: province,
          postalCode: `${postal.slice(0, 3)} ${postal.slice(3)}`,
          countryCode: "CA",
        },
        items: items.map((i, n) => ({
          sellerSku: i.sku.trim(),
          sellerFulfillmentOrderItemId: String(n + 1),
          quantity: i.quantity,
        })),
        shippingSpeedCategories: [speed],
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error("[mcf-quote] preview failed", res.status);
      return null;
    }
    const json = await res.json();
    const previews: any[] = json?.payload?.fulfillmentPreviews ?? [];
    const p = previews.find((x) => x?.shippingSpeedCategory === speed && x?.isFulfillable) ?? null;
    console.log("[mcf-quote] preview", JSON.stringify({ items, speed, fees: p?.estimatedFees, weight: p?.estimatedShippingWeight, all: previews.map((x) => ({ s: x?.shippingSpeedCategory, ok: x?.isFulfillable })) }));
    if (!p) return null;
    let total = 0;
    for (const fee of p.estimatedFees ?? []) {
      if (fee?.amount?.currencyCode && fee.amount.currencyCode !== "CAD") return null;
      total += Number(fee?.amount?.value ?? 0);
    }
    const cents = Math.round(total * 100);
    return cents > 0 ? cents : null;
  } catch (e) {
    console.error("[mcf-quote]", e);
    return null;
  }
}
