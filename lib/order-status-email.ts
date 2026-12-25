import { createAdminClient } from "@/lib/supabase/admin";
import { isEmailConfigured, sendAppEmail, type Department } from "@/lib/email";
import { brandedEmail, siteUrl } from "@/lib/email-template";

export type OrderEmailKind = "out_for_delivery" | "delivered" | "cancelled" | "refunded" | "item_cancelled";

const COPY: Record<OrderEmailKind, { department: Department; subject: (n: string) => string; title: string; intro: (n: string) => string; note: string }> = {
  out_for_delivery: {
    department: "delivery",
    subject: (n) => `Your Canuck Motors order ${n} is out for delivery`,
    title: "Your order is out for delivery",
    intro: (n) => `your Canuck Motors order ${n} is out for delivery and should arrive soon.`,
    note: "Please make sure someone can receive the package.",
  },
  delivered: {
    department: "delivery",
    subject: (n) => `Your Canuck Motors order ${n} was delivered`,
    title: "Your order was delivered",
    intro: (n) => `your Canuck Motors order ${n} has been delivered. We hope everything fits.`,
    note: "If something is wrong, reply to this email or open your order to start a return.",
  },
  cancelled: {
    department: "orders",
    subject: (n) => `Your Canuck Motors order ${n} was cancelled`,
    title: "Your order was cancelled",
    intro: (n) => `your Canuck Motors order ${n} has been cancelled.`,
    note: "If you paid, any refund goes back to your original payment method. Banks usually take 5 to 10 business days.",
  },
  item_cancelled: {
    department: "orders",
    subject: (n) => `An item on your Canuck Motors order ${n} was cancelled`,
    title: "An item was cancelled",
    intro: (n) => `an item on your Canuck Motors order ${n} has been cancelled.`,
    note: "The refund goes back to your original payment method. Banks usually take 5 to 10 business days.",
  },
  refunded: {
    department: "payment",
    subject: (n) => `Your Canuck Motors refund for order ${n}`,
    title: "Your refund was issued",
    intro: (n) => `we have issued a refund for your Canuck Motors order ${n}.`,
    note: "The money goes back to your original payment method. Banks usually take 5 to 10 business days to show it.",
  },
};

// Emails the customer about an order event. Never throws: returns a short message for the logs.
export async function emailOrderEvent(orderId: string, kind: OrderEmailKind, opts: { amount?: number } = {}): Promise<string> {
  try {
    const c = COPY[kind];
    if (!isEmailConfigured(c.department)) return `Email is not set up for ${c.department}, so the customer was not emailed.`;

    const { data: order } = await createAdminClient()
      .from("orders")
      .select("order_number, customer_email, customer_name")
      .eq("id", orderId)
      .maybeSingle();
    const to = String(order?.customer_email ?? "").trim();
    if (!to) return "This order has no customer email, so no email was sent.";

    const number = String(order?.order_number ?? "");
    const name = String(order?.customer_name ?? "").trim() || "there";
    const rows: [string, string][] = [["Order", number]];
    if (opts.amount && opts.amount > 0) rows.push(["Refund amount", `$${opts.amount.toFixed(2)} CAD`]);

    const text = [
      `Hi ${name},`,
      `${c.intro(number).charAt(0).toUpperCase()}${c.intro(number).slice(1)}`,
      rows.map(([k, v]) => `${k}: ${v}`).join("\n"),
      c.note,
      "Questions? Reply to this email or call 604-445-0147.",
      "Canuck Motors",
    ].join("\n\n");

    const html = brandedEmail({
      preheader: c.title,
      title: c.title,
      blocks: [
        { type: "text", text: `Hi ${name}, ${c.intro(number)}` },
        { type: "rows", rows },
        { type: "button", label: "View your order", url: `${siteUrl()}/account/orders/${orderId}` },
        { type: "note", text: `${c.note}\nQuestions? Reply to this email or call 604-445-0147.` },
      ],
    });

    await sendAppEmail({ department: c.department, to, subject: c.subject(number), text, html });
    return `Customer emailed at ${to}.`;
  } catch (error) {
    console.error("Order email failed:", error);
    return `The email could not be sent: ${error instanceof Error ? error.message : "Unknown email error"}`;
  }
}
