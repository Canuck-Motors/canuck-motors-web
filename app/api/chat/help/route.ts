import { NextResponse } from "next/server";
import { HELP, isHelpId, orderReply } from "@/lib/axel-help";
import { myOrders } from "@/lib/my-orders";

// Axel's order answers, built from the signed-in customer's own orders
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("topic");
  if (!isHelpId(id) || !HELP[id].orders) return NextResponse.json({ error: "Unknown topic" }, { status: 400 });
  try {
    return NextResponse.json(orderReply(id, await myOrders()), { headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    console.error("Axel order help failed:", error);
    return NextResponse.json({ error: "Lookup failed" }, { status: 500 });
  }
}
