import PageLine from "@/components/PageLine";
import OfferFall from "@/components/promo/OfferFall";
import styles from "./BrandDrive.module.css";
import BrandDrive from "./BrandDrive";
import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { getCoverage } from "@/lib/brand-coverage";
import { BrandSearchGrid } from "@/components/BrandSearchGrid";

export const metadata: Metadata = {
  title: "Vehicle Brands",
  description:
    "Browse vehicle brands supported by the Canuck Motors fitment catalog and start finding compatible automotive parts.",
  alternates: { canonical: "/brands" },
};

async function getBrands() {
  "use cache";
  cacheLife({ stale: 7200, revalidate: 3600, expire: 86400 });
  cacheTag("vehicle-brands");

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("manufacturer")
    .select("id, manufacturer_name, slug")
    .order("manufacturer_name");

  if (error) throw new Error("Unable to load vehicle brands.");
  const coverage = await getCoverage();
  const all = data ?? [];
  return coverage ? all.filter((b) => coverage.brands.has(Number(b.id))) : all;
}

export default async function BrandsPage() {
  const brands = await getBrands();

  return (
    <>
      <main className="min-h-screen bg-white">
        <section className="relative isolate overflow-hidden bg-ink text-white">
          {/* Animated background (decoration only) */}
          <div aria-hidden="true" className={`${styles.scene} pointer-events-none absolute inset-0 -z-10`}>
            <div className="cm-grid-drift absolute inset-0 opacity-[0.07] [background-image:linear-gradient(rgba(255,255,255,.7)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.7)_1px,transparent_1px)] [background-size:64px_64px] [mask-image:radial-gradient(ellipse_at_75%_40%,#000_15%,transparent_70%)]" />
            <div className="cm-glow absolute -right-16 -top-20 h-96 w-96 rounded-full bg-brand/30 blur-3xl" />
            <div className="cm-glow absolute -bottom-28 left-1/3 h-72 w-72 rounded-full bg-brand/15 blur-3xl [animation-delay:-3s]" />
            <BrandDrive />
            {/* Brand names scrolling past; the clickable list is below */}
            <div className="cm-marquee absolute inset-x-0 bottom-3 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_10%,#000_90%,transparent)]">
              <div className="cm-marquee-track cm-marquee-rev whitespace-nowrap">
                {[0, 1].map((rep) => (
                  <div key={rep} className="flex shrink-0 items-center gap-10 pr-10">
                    {brands.slice(0, 24).map((b) => (
                      <span key={`${rep}-${b.id}`} className="text-xl font-black uppercase tracking-[0.14em] text-white/[0.07] md:text-3xl">
                        {b.manufacturer_name}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className={`${styles.copy} cm-container relative pb-20 pt-14 md:pb-28 md:pt-20`}>
            <p className="cm-eyebrow">Fitment catalog</p>
            <h1 className="mt-3 text-4xl font-black tracking-[-0.045em] md:text-6xl">
              Browse by vehicle brand.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-white/65">
              Choose a vehicle brand to explore supported models and then confirm
              fitment before ordering.
            </p>
          </div>
          <PageLine />
          <OfferFall />
        </section>

        <section className="cm-container py-12 md:py-16">
          <div className="mb-8 text-center">
            <p className="cm-eyebrow">Find your brand</p>
            <h2 className="cm-section-title mt-3">Search vehicle manufacturers</h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
              Start typing a brand name to instantly narrow the list.
            </p>
          </div>

          <BrandSearchGrid brands={brands} />
        </section>
      </main>
    </>
  );
}
