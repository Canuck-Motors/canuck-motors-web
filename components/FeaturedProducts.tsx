import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cacheLife, cacheTag } from "next/cache";

import { createPublicClient } from "@/lib/supabase/public";
import ProductGridView from "@/components/ProductGridView";
import { ProductCard } from "@/components/ProductCard";
import { isVideo } from "@/lib/product-images";
import { PRODUCT_TYPE_ORDER, typeRank } from "@/lib/product-order";
import { getHiddenCategoryFilter } from "@/lib/categories";

type FeaturedProduct = {
  id: number;
  product_name: string;
  price: number | null;
  sku: string | null;
  default_image: boolean | null;
  slug?: string | null;
  title_tag?: string | null;
};

// SKUs hidden from the Featured Products section
const HIDDEN_SKUS = new Set(["CM1203072", "CM1204230"]);

async function getFeaturedProducts(): Promise<FeaturedProduct[]> {
  "use cache";

  cacheLife({
    stale: 3600,
    revalidate: 1800,
    expire: 86400,
  });

  cacheTag("featured-products");

  const supabase = createPublicClient();

  // Three of each type (4 types = 12 products, 3 rows of 4), in the company's order (water pump first),
  // preferring products that already have a photo
  const picks = await Promise.all(
    PRODUCT_TYPE_ORDER.map(async ({ match, exclude }) => {
      const hiddenCats = await getHiddenCategoryFilter();
      let q = supabase
        .from("products")
        .select(`
          id,
          product_name,
          price,
          sku,
          default_image,
          slug,
          title_tag,
          product_images ( path, sort_order )
        `)
        .eq("is_active", true)
        .eq("is_delete", false)
        .not("product_category_id", "in", hiddenCats)
        .ilike("product_name", `%${match}%`)
        .order("product_name")
        .limit(20);

      if (exclude) q = q.not("product_name", "ilike", `%${exclude}%`);

      const { data, error } = await q;
      if (error) {
        console.error("Error loading products:", error.message);
        return [];
      }

      const rows = ((data ?? []) as FeaturedProduct[]).filter(
        (r) => !HIDDEN_SKUS.has((r.sku ?? "").trim().toUpperCase()),
      );
      const withPhoto = rows.filter((r) => (r as any).product_images?.some((i: any) => !isVideo(i.path)));
      const withoutPhoto = rows.filter((r) => !(r as any).product_images?.some((i: any) => !isVideo(i.path)));
      return [...withPhoto, ...withoutPhoto];
    }),
  );

  // 3 per type first, then fill any gaps from the leftovers up to 12 total
  const TOTAL = 12;
  const chosen = picks.flatMap((rows) => rows.slice(0, 3));
  const seen = new Set(chosen.map((p) => p.id));
  for (const p of picks.flatMap((rows) => rows.slice(3))) {
    if (chosen.length >= TOTAL) break;
    if (!seen.has(p.id)) {
      seen.add(p.id);
      chosen.push(p);
    }
  }
  return chosen.slice(0, TOTAL);
}

// Phones only: show 2 water pumps, 2 brake pads and 1 timing belt kit so the page is short.
const PHONE_LIMIT: Record<number, number> = { 0: 2, 1: 2, 2: 1 };

export async function FeaturedProducts() {
  const products = await getFeaturedProducts();
  const seenByType: Record<number, number> = {};
  const showOnPhone = new Set<number>();
  for (const p of products) {
    const rank = typeRank(p.product_name);
    seenByType[rank] = (seenByType[rank] ?? 0) + 1;
    if (seenByType[rank] <= (PHONE_LIMIT[rank] ?? 0)) showOnPhone.add(p.id);
  }

  return (
    <section
      className="relative overflow-hidden bg-secondary py-20 md:py-24"
      aria-labelledby="featured-products-heading"
    >
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent,rgba(214,40,40,0.035),transparent)]" />

      <div className="cm-container relative">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="cm-eyebrow">Popular right now</p>

            <h2 id="featured-products-heading" className="cm-section-title mt-3">
              Featured Products
            </h2>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
              Explore trusted replacement parts and components from the Canuck Motors catalog.
            </p>
          </div>

          <Link
            href="/products"
            className="hidden items-center gap-2 rounded-full border border-black/10 bg-white px-4 py-2 text-sm font-bold text-ink transition hover:border-brand/30 hover:text-brand sm:inline-flex"
          >
            View all
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {products.length === 0 ? (
          <div className="cm-card mt-10 p-10 text-center">
            <p className="text-muted-foreground">
              Featured products are currently unavailable.
            </p>
          </div>
        ) : (
          <div className="mt-10">
            <ProductGridView>
              {products.map((product) => (
                <div key={product.id} className={showOnPhone.has(product.id) ? "" : "max-sm:hidden"}>
                  <ProductCard product={product} />
                </div>
              ))}
            </ProductGridView>
          </div>
        )}

        {products.length > 0 && (
          <div className="mt-8 text-center sm:hidden">
            <Link href="/products" className="cm-button-primary">
              View all products
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
