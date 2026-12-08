import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// True when the admin turned on "Amazon redirect" (customers buy on Amazon, no cart/checkout/Uber).
// Read live; never cached, so the admin switch takes effect right away.
export async function isAmazonRedirectOn(): Promise<boolean> {
  try {
    const { data, error } = await createAdminClient()
      .from("fulfillment_settings")
      .select("amazon_redirect_enabled")
      .eq("id", 1)
      .maybeSingle();
    if (error) console.error("[fulfillment-mode]", error.message);
    return Boolean(data?.amazon_redirect_enabled);
  } catch (e) {
    console.error("[fulfillment-mode]", e);
    return false;
  }
}

function uberDirectConfigured() {
  const required = [
    "UBER_DIRECT_CLIENT_ID",
    "UBER_DIRECT_CLIENT_SECRET",
    "UBER_DIRECT_CUSTOMER_ID",
    "UBER_WEBHOOK_SIGNING_KEY",
    "UBER_PICKUP_NAME",
    "UBER_PICKUP_PHONE",
    "UBER_PICKUP_STREET",
    "UBER_PICKUP_CITY",
    "UBER_PICKUP_STATE",
    "UBER_PICKUP_ZIP",
  ];
  return required.every((key) => Boolean(process.env[key]?.trim()));
}

// Uber is available only when both the admin switch and the complete server-side
// Uber Direct configuration are present. Missing credentials should fail closed.
export async function isUberEnabled(): Promise<boolean> {
  if (!uberDirectConfigured()) return false;

  try {
    const { data, error } = await createAdminClient()
      .from("fulfillment_settings")
      .select("uber_enabled")
      .eq("id", 1)
      .maybeSingle();
    if (error) {
      console.error("[fulfillment-mode]", error.message);
      return false;
    }
    return data?.uber_enabled !== false;
  } catch (e) {
    console.error("[fulfillment-mode]", e);
    return false;
  }
}
