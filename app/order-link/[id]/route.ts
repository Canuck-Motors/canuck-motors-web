import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// The "View your order" button in customer emails points here. One link, two destinations:
// staff land on that order in the admin Orders page, customers on their own order page.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const home = (path: string) => NextResponse.redirect(new URL(path, request.url));
  if (!/^[0-9a-f-]{36}$/i.test(id)) return home("/");

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return home("/login");

  const { data: role } = await supabase.rpc("current_user_staff_role");
  if (role) {
    const { data: order } = await createAdminClient().from("orders").select("order_number").eq("id", id).maybeSingle();
    const number = String(order?.order_number ?? "");
    return home(number ? `/admin/orders?order=${encodeURIComponent(number)}` : "/admin/orders");
  }
  return home(`/account/orders/${id}`);
}
