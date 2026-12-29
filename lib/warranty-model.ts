export const week = 168 * 3600000;
export const stages = {
  registered: [
    "Registered",
    "Keep your installation records. If the part fails, open this order to start a claim.",
  ],
  submitted: [
    "Claim submitted",
    "Our team will compare your new evidence with the original registration.",
  ],
  inspection: [
    "Prepaid inspection requested",
    "Download your label from this email or your order. Pack the part securely, attach the label to the outside of the box and keep your drop-off receipt. Canuck Motors covers postage.",
  ],
  received: [
    "Part received",
    "Your part is with our team for a physical inspection.",
  ],
  approved: [
    "Replacement approved",
    "Canuck Motors will ship a replacement at no charge. We’ll send tracking when it leaves.",
  ],
  shipped: [
    "Replacement shipped",
    "Your replacement is on its way. Canuck Motors has covered shipping.",
  ],
  completed: [
    "Replacement delivered",
    "Contact us with your order number if you still need help.",
  ],
} as const;
export type Status = keyof typeof stages;
export type RecordView = {
  id: string;
  item_id: number;
  unit: number;
  status: Status;
  vehicle: Record<string, string>;
  baseline_km: number;
  claim_km: number | null;
  registered_at: string;
  claimed_at: string | null;
  issue: string | null;
  inbound: string | null;
  outbound: string | null;
  note: string | null;
};
export const kinds = {
  baseline: "Odometer photo at registration",
  odometer: "Current odometer photo",
  part: "Photo of the affected part",
  video: "Video of the part and problem",
  label: "Prepaid return label",
};
export type Kind = keyof typeof kinds;
export const actions: Partial<Record<Status, Partial<Record<Status, string>>>> =
  {
    submitted: {
      approved: "Approve replacement",
      inspection: "Request physical inspection",
    },
    inspection: { received: "Confirm part received" },
    received: { approved: "Approve after inspection" },
    approved: { shipped: "Record replacement shipment" },
    shipped: { completed: "Confirm replacement delivered" },
  };
export const prompt =
  "Register each part in My orders within 7 days of delivery. Have your vehicle details and an odometer photo ready. You can file a claim later under the applicable warranty.";
export function openWindow(delivered: number, now: number) {
  return now >= delivered && now < delivered + week;
}

export function deliveryDay(delivered: number) {
  if (!Number.isFinite(delivered)) return "";
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Vancouver",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(delivered);
}

export function installationError(installed: string, delivered: number) {
  const first = deliveryDay(delivered);
  if (!first)
    return "We couldn’t confirm your delivery date. Please contact support.";
  if (installed < first)
    return (
      "Installation date can’t be earlier than your delivery date (" +
      first +
      ")."
    );
  if (installed > deliveryDay(Date.now()))
    return "Installation date can’t be in the future.";
  return "";
}
