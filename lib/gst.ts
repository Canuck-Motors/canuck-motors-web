// GST/HST number rules, shared by the profile form and the server.

// "123456789", "123456789 rt 0001" and "123456789RT0001" all become "123456789RT0001"
export function normalizeGst(raw: string) {
  const v = raw.toUpperCase().replace(/[\s-]/g, "");
  return /^\d{9}$/.test(v) ? `${v}RT0001` : v;
}

export const formatGst = (gst: string) => gst.replace(/^(\d{9})(RT\d{4})$/, "$1 $2");

// Returns what is wrong, or null. Empty is fine: the field is optional.
export function gstError(raw: string): string | null {
  const gst = normalizeGst(raw);
  if (!gst) return null;
  if (!/^\d{9}RT\d{4}$/.test(gst)) return "GST number should look like 123456789 RT0001.";
  // The first 9 digits carry a check digit (Luhn), which catches typing mistakes
  const sum = [...gst.slice(0, 9)].reduce((total, digit, i) => {
    const n = Number(digit) * (i % 2 ? 2 : 1);
    return total + (n > 9 ? n - 9 : n);
  }, 0);
  return sum % 10 === 0 ? null : "That GST number does not look right. Please check for a typo.";
}

export type GstCheck = "verified" | "invalid" | "unverified";

// Reads a Lookuptax answer. Only a clear "not registered" is a rejection; a name that
// doesn't match, or a registry that is down, just leaves the number unverified.
export function readLookup(body: unknown): GstCheck {
  const result = (body as { result?: { status?: string; reason?: string } } | null)?.result;
  if (result?.status === "VALID") return "verified";
  if (
    result?.status === "INVALID" &&
    ["INVALID_FORMAT", "INVALID_CHECKSUM", "NOT_REGISTERED", "NOT_ACTIVE", "INACTIVE"].includes(result.reason ?? "")
  ) {
    return "invalid";
  }
  return "unverified";
}
