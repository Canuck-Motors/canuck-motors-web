import type { SupabaseClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { createAdminClient } from "@/lib/supabase/admin";
import { sortByTypeOrder } from "@/lib/product-order";

export type PublicCategory = {
  id: number;
  category_name: string;
  slug: string;
  image_path: string | null;
  sort_order: number | null;
};

// Active categories that contain at least one visible product, in the order set in admin
// (falls back to the built-in order until database/admin_categories.sql has been run).
export async function getVisibleCategories(supabase: SupabaseClient): Promise<PublicCategory[]> {
  let res: { data: unknown[] | null; error: unknown } = await supabase
    .from("product_categories")
    .select("id, category_name, slug, image_path, sort_order")
    .eq("is_active", true)
    .eq("is_delete", false)
    .order("category_name");

  if (res.error) {
    res = await supabase
      .from("product_categories")
      .select("id, category_name, slug")
      .eq("is_active", true)
      .eq("is_delete", false)
      .order("category_name");
  }
  if (res.error) throw new Error("Unable to load categories.");

  let rows: PublicCategory[] = ((res.data ?? []) as Partial<PublicCategory>[]).map((c) => ({
    id: c.id as number,
    category_name: c.category_name as string,
    slug: c.slug as string,
    image_path: c.image_path ?? null,
    sort_order: c.sort_order ?? null,
  }));

  const used = await supabase.rpc("categories_with_products");
  if (!used.error) {
    const ids = new Set(((used.data ?? []) as { category_id: number }[]).map((r) => Number(r.category_id)));
    rows = rows.filter((c) => ids.has(Number(c.id)));
  }

  if (rows.some((c) => c.sort_order !== null)) {
    return rows.sort(
      (a, b) =>
        (a.sort_order ?? 9999) - (b.sort_order ?? 9999) ||
        a.category_name.localeCompare(b.category_name)
    );
  }
  return sortByTypeOrder(rows, (c) => c.category_name);
}

// Categories the admin switched OFF (Top menu). Their products are hidden everywhere on the public site.
export async function getHiddenCategoryIds(): Promise<number[]> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 60, expire: 3600 });
  cacheTag("product-categories");
  try {
    // Service role: the public key can't see categories that are switched off.
    const { data, error } = await createAdminClient()
      .from("product_categories")
      .select("id")
      .eq("is_active", false)
      .eq("is_delete", false);
    if (error) {
      console.error("Closed categories lookup failed:", error.message);
      return [];
    }
    return (data ?? []).map((r) => Number((r as { id: number }).id));
  } catch (e) {
    console.error("Closed categories lookup failed:", e instanceof Error ? e.message : e);
    return [];
  }
}

// "(1,2)" for .not("product_category_id", "in", ...) on any public products query ("(0)" when nothing is off).
export async function getHiddenCategoryFilter(): Promise<string> {
  const ids = await getHiddenCategoryIds();
  return `(${ids.length ? ids.join(",") : 0})`;
}

// ---- Closed (switched OFF) categories: used by the chatbot to say "we have closed that category" ----
async function getCategoryStates(): Promise<{ name: string; active: boolean }[]> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 60, expire: 3600 });
  cacheTag("product-categories");
  try {
    const { data, error } = await createAdminClient()
      .from("product_categories")
      .select("category_name, is_active")
      .eq("is_delete", false);
    if (error) return [];
    return (data ?? []).map((c) => ({ name: String(c.category_name), active: c.is_active !== false }));
  } catch {
    return [];
  }
}

const STOP = new Set(["the", "for", "and", "with", "kit", "set", "new", "part", "parts", "assembly"]);
const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w.length >= 3 && !STOP.has(w))
    .map((w) => w.replace(/s$/, ""));

// Name of a switched-off category that this part text refers to ("water pump"), or null.
// Returns null when an open category matches the same words too (the part may still be sold).
export async function closedCategoryFor(text: string): Promise<string | null> {
  const t = words(text);
  if (!t.length) return null;
  const cats = await getCategoryStates();
  const fits = (name: string) => {
    const c = words(name);
    return t.every((w) => c.includes(w)) || text.toLowerCase().includes(name.toLowerCase());
  };
  const closed = cats.find((c) => !c.active && fits(c.name));
  if (!closed) return null;
  return cats.some((c) => c.active && fits(c.name)) ? null : closed.name;
}
