import { cacheLife, cacheTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";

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
