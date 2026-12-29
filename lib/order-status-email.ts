import { invitation } from "@/lib/warranty";
import { createAdminClient } from "@/lib/supabase/admin";
import { isEmailConfigured, sendAppEmail, type Department } from "@/lib/email";
import { brandedEmail, siteUrl } from "@/lib/email-template";
import { buildReturnLabelPdf, saveReturnLabelSnapshot } from "@/lib/return-label";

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

    const deadline = kind === "delivered" ? await invitation(orderId) : null;
    const warrantyUrl = siteUrl() + "/account/orders/" + orderId + "/warranty";
    const reminder = "Register each remaining part by " + deadline + ". Have your vehicle details and odometer photo ready.";
    const text = [
      `Hi ${name},`,
      `${c.intro(number).charAt(0).toUpperCase()}${c.intro(number).slice(1)}`,
      rows.map(([k, v]) => `${k}: ${v}`).join("\n"),
      ...(deadline ? [reminder, warrantyUrl] : []),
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
        ...(deadline ? [
          { type: "text" as const, text: reminder },
          { type: "button" as const, label: "Register warranty", url: warrantyUrl },
        ] : []),
        { type: "button", label: "View your order", url: `${siteUrl()}/order-link/${orderId}` },
        { type: "note", text: `${c.note}\nQuestions? Reply to this email or call 604-445-0147.` },
      ],
    });

    await sendAppEmail({ department: c.department, to, subject: c.subject(number), text, html });
    if (deadline) await createAdminClient().from("warranty_deliveries").update({ invited_at: new Date().toISOString() }).eq("order_id", orderId);
    return `Customer emailed at ${to}.`;
  } catch (error) {
    console.error("Order email failed:", error);
    return `The email could not be sent: ${error instanceof Error ? error.message : "Unknown email error"}`;
  }
}

// A customer just asked for a return or exchange: confirm it to the customer and alert the returns inbox.
// Never throws: a mail problem must not make a saved request look like it failed.
export async function emailReturnSubmitted(input: {
  requestId?: string | null;
  orderId: string;
  requestType: "return" | "exchange";
  reasonCode: string;
  reasonText: string;
  items: { order_item_id: number; quantity: number }[];
}): Promise<string> {
  try {
    if (!isEmailConfigured("returns")) return "Email is not set up for returns, so nobody was emailed.";
    const admin = createAdminClient();
    const { data: order } = await admin.from("orders").select("order_number, customer_email, customer_name").eq("id", input.orderId).maybeSingle();
    const { data: found } = await admin.from("order_items").select("id, product_name, sku").in("id", input.items.map((i) => i.order_item_id));
    const label = new Map((found ?? []).map((r) => [Number(r.id), `${r.product_name ?? r.sku ?? "Item"}${r.sku ? ` (SKU: ${r.sku})` : ""}`]));
    const lines = input.items.map((i) => `${i.quantity} × ${label.get(i.order_item_id) ?? "Item"}`);

    const number = String(order?.order_number ?? "");
    const name = String(order?.customer_name ?? "").trim() || "there";
    const kind = input.requestType === "exchange" ? "exchange" : "return";
    const reason = input.reasonCode.replaceAll("_", " ");
    const details = input.reasonText.trim();
    const results: string[] = [];

    // A return gets its label straight away: attach it to the "we received your request" email.
    let labelPdf: Buffer | null = null;
    let labelName = "";
    if (input.requestType === "return" && input.requestId) {
      try {
        const data = await saveReturnLabelSnapshot(input.requestId);
        if (data) {
          labelPdf = Buffer.from(buildReturnLabelPdf(data));
          labelName = `return-label-${data.returnRef}.pdf`;
        } else {
          console.error("Return label could not be built for", input.requestId);
        }
      } catch (e) {
        console.error("Return label failed:", e instanceof Error ? e.message : e);
      }
    }
    const labelLine = labelPdf
      ? "Your return label is coming in a separate email in a moment. Please wait for it before you send anything back."
      : "Please don't send anything back until we email you the return instructions.";

    const to = String(order?.customer_email ?? "").trim();
    const fail = (who: string, e: unknown) => {
      const m = e instanceof Error ? e.message : String(e);
      console.error(`Return email to ${who} failed:`, m);
      results.push(`${who} NOT emailed (${m})`);
    };
    if (to) try {
      const rows: [string, string][] = [["Order", number], ["Request", kind === "exchange" ? "Exchange" : "Return"], ["Reason", reason]];
      await sendAppEmail({
        department: "returns",
        to,
        subject: `We received your ${kind} request - Order ${number}`,
        text: [
          `Hi ${name},`,
          `We received your ${kind} request for order ${number}. Our team will review it and email you the next steps, usually within 1 to 2 business days.`,
          `Items:\n${lines.join("\n")}`,
          `Reason: ${reason}`,
          labelLine,
          "Questions? Reply to this email or call 604-445-0147.\n\nCanuck Motors",
        ].join("\n\n"),
        html: brandedEmail({
          preheader: `We received your ${kind} request.`,
          title: `We received your ${kind} request`,
          blocks: [
            { type: "text", text: `Hi ${name}, we received your ${kind} request for order ${number}. Our team will review it and email you the next steps, usually within 1 to 2 business days.` },
            { type: "rows", rows },
            { type: "box", title: "Items", lines },
            { type: "button", label: "View your order", url: `${siteUrl()}/order-link/${input.orderId}` },
            { type: "note", text: `${labelLine}\nQuestions? Reply to this email or call 604-445-0147.` },
          ],
        }),
      });
      results.push(`customer emailed at ${to}`);

      // Second email, right after the first: the return label (PDF attached)
      if (labelPdf) {
        try {
          const lrows: [string, string][] = [["Order", number], ["Return reference", labelName.replace(/^return-label-|\.pdf$/g, "")]];
          await sendAppEmail({
            department: "returns",
            to,
            subject: `Your return label - Order ${number}`,
            text: [
              `Hi ${name},`,
              `Here is your return label for order ${number}. It is attached to this email as a PDF.`,
              "Print it at 100% (do not scale it), attach it flat to the outside of the box without covering the barcode, put the item inside, and send it back with any carrier. Return postage is not included.",
              "Keep your carrier receipt and tracking number until the return is completed.",
              "Questions? Reply to this email or call 604-445-0147.\n\nCanuck Motors",
            ].join("\n\n"),
            html: brandedEmail({
              preheader: "Your return label is attached.",
              title: "Your return label",
              blocks: [
                { type: "text", text: `Hi ${name}, here is your return label for order ${number}. It is attached to this email as a PDF.` },
                { type: "rows", rows: lrows },
                { type: "steps", steps: ["Print the PDF at 100% (do not scale it).", "Attach the label flat to the outside of the box, without covering the barcode.", "Send the item back with any carrier. Return postage is not included.", "Keep your carrier receipt and tracking number until the return is completed."] },
                { type: "button", label: "View your order", url: `${siteUrl()}/order-link/${input.orderId}` },
                { type: "note", text: "Questions? Reply to this email or call 604-445-0147." },
              ],
            }),
            attachments: [{ filename: labelName, content: labelPdf, contentType: "application/pdf" }],
          });
          results.push("return label emailed");
        } catch (e) {
          fail("customer (label)", e);
        }
      }
    } catch (e) {
      fail("customer", e);
    } else {
      results.push("order has no customer email");
    }

    const staff = process.env.RETURNS_NOTIFY_EMAIL?.trim() || "returns@canuckmotors.ca";
    // Sent from the orders mailbox so the alert is not a mailbox emailing itself (mail servers often junk or drop that)
    try { await sendAppEmail({
      department: "orders",
      to: staff,
      subject: `New ${kind} request - Order ${number}`,
      text: [`New ${kind} request.`, `Order: ${number}`, `Customer: ${name} ${to}`, `Items:\n${lines.join("\n")}`, `Reason: ${reason}`, details ? `Details: ${details}` : "", `Review it: ${siteUrl()}/admin/returns`].filter(Boolean).join("\n\n"),
      html: brandedEmail({
        preheader: `New ${kind} request for order ${number}`,
        title: `New ${kind} request`,
        blocks: [
          { type: "rows", rows: [["Order", number], ["Customer", `${name} ${to}`.trim()], ["Reason", reason]] },
          { type: "box", title: "Items", lines },
          ...(details ? [{ type: "text" as const, text: `Customer's details: ${details}` }] : []),
          { type: "button", label: "Review the request", url: `${siteUrl()}/admin/returns` },
        ],
      }),
    });
    results.push(`team alerted at ${staff}`);
    } catch (e) {
      fail("team", e);
    }
    return results.join(", ");
  } catch (error) {
    console.error("Return submitted email failed:", error);
    return `The email could not be sent: ${error instanceof Error ? error.message : "Unknown email error"}`;
  }
}
