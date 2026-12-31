import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { gstError, normalizeGst, readLookup, type GstCheck } from "@/lib/gst";

export type CustomerGst = { gst_number: string | null; business_name: string | null; status: "verified" | "unverified" };

const DAILY_CHECKS = 5; // per customer, so nobody can use up the monthly lookups

// available=false when database/customer_gst.sql has not been run, so pages keep working without it.
export async function loadCustomerGst(authUserId: string) {
  const { data, error } = await createAdminClient()
    .from("customer_gst")
    .select("gst_number, business_name, status, checks, checks_on")
    .eq("auth_user_id", authUserId)
    .maybeSingle();
  if (error) console.error("Customer GST unavailable:", error.message);
  return { available: !error, row: data as (CustomerGst & { checks: number; checks_on: string | null }) | null };
}

// Asks Lookuptax to check the number and name against the CRA registry. Never throws.
async function lookUp(gst: string, businessName: string): Promise<GstCheck> {
  const url = new URL("https://api.lookuptax.com/validate");
  url.searchParams.set("country_iso", "CA");
  url.searchParams.set("tin", gst);
  url.searchParams.set("additional_params[name]", businessName); // the registry matches on name
  try {
    const res = await fetch(url, {
      headers: { "X-API-Key": process.env.LOOKUPTAX_API_KEY!.trim() },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error("GST lookup failed with status", res.status);
      return "unverified";
    }
    return readLookup(await res.json());
  } catch (error) {
    console.error("GST lookup failed:", error instanceof Error ? error.name : "unknown error");
    return "unverified";
  }
}

// Returns a message when the number can't be accepted, or null when it was saved.
export async function saveCustomerGst(authUserId: string, rawGst: string, businessName: string): Promise<string | null> {
  const gst = normalizeGst(rawGst);
  const problem = gstError(gst);
  if (problem) return problem;
  if (gst && businessName.length < 2) return "Please enter the business name registered with your GST number.";

  const { available, row } = await loadCustomerGst(authUserId);
  if (!available) return gst ? "GST numbers can't be saved yet. Please try again later." : null;
  if (!gst && !row?.gst_number) return null;

  const same = row?.gst_number === gst && row.business_name === businessName;
  if (same && row.status === "verified") return null;

  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  let checks = row?.checks_on === today ? row.checks : 0;
  let status: CustomerGst["status"] = "unverified";

  if (gst && process.env.LOOKUPTAX_API_KEY?.trim() && checks < DAILY_CHECKS) {
    checks += 1;
    const result = await lookUp(gst, businessName);
    if (result === "invalid") {
      // Count the attempt but keep whatever was saved before
      await admin.from("customer_gst").upsert({ auth_user_id: authUserId, checks, checks_on: today }, { onConflict: "auth_user_id" });
      return "This GST number is not registered with the CRA. Please check it, or leave it empty.";
    }
    status = result;
  }

  const { error } = await admin.from("customer_gst").upsert(
    {
      auth_user_id: authUserId,
      gst_number: gst || null,
      business_name: gst ? businessName : null,
      status,
      checks,
      checks_on: today,
      updated_on: new Date().toISOString(),
    },
    { onConflict: "auth_user_id" }
  );
  if (error) {
    console.error("Customer GST not saved:", error.message);
    return "We could not save your GST number. Please try again.";
  }
  return null;
}

// Copies the buyer's GST details onto a new order for its invoice. This does NOT change the tax:
// GST-registered buyers pay GST/HST like everyone else and claim it back from the CRA.
export async function copyGstToOrder(authUserId: string, orderId: string) {
  try {
    const { row } = await loadCustomerGst(authUserId);
    if (!row?.gst_number) return;
    const { error } = await createAdminClient()
      .from("orders")
      .update({ buyer_gst_number: row.gst_number, buyer_business_name: row.business_name })
      .eq("id", orderId);
    if (error) console.error("Buyer GST not added to order", orderId, error.message);
  } catch (error) {
    console.error("Buyer GST not added to order", orderId, error); // never block a payment for this
  }
}
