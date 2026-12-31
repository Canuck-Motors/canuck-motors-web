import { Suspense } from "react";
import { Hero } from "@/components/hero";
import { FeaturedProducts } from "@/components/FeaturedProducts";
import { AmazonReviews } from "@/components/AmazonReviews";
import TrustStrip from "@/components/TrustStrip";
import Reveal from "@/components/Reveal";
import FallingScene from "@/components/promo/FallingScene";
import PromoBanner from "@/components/promo/PromoBanner";
import { getActivePromo } from "@/lib/promo-store";

// Fixed-height placeholder so the page does not jump when data arrives
// (keeps Cumulative Layout Shift low, which helps SEO).
function SectionSkeleton({
  label,
  heightClass,
}: {
  label: string;
  heightClass: string;
}) {
  return (
    <div className="cm-container py-10" role="status" aria-label={label}>
      <div className={`${heightClass} animate-pulse rounded-3xl bg-secondary`} />
    </div>
  );
}

export default async function Home() {
  const promo = await getActivePromo();
  return (
    <>


      <main id="main-content">
        <div className="relative">
          <Hero offer={promo} />
          {promo && promo.content.fall !== "none" && <FallingScene kind={promo.content.fall} endsAt={promo.ends_at} />}
        </div>

        {promo?.show_home && (
          <div className="cm-container pt-10 md:pt-14">
            <PromoBanner content={promo.content} link={promo.link} endsAt={promo.ends_at} />
          </div>
        )}

        <Reveal>
          <TrustStrip />
        </Reveal>

        <AmazonReviews falling={promo && promo.content.fall !== "none" ? <FallingScene kind={promo.content.fall} endsAt={promo.ends_at} fromMenu={false} more /> : undefined} />

        <Suspense
          fallback={
            <SectionSkeleton label="Loading products" heightClass="h-96" />
          }
        >
          <Reveal>
            <FeaturedProducts />
          </Reveal>
        </Suspense>
      </main>
    </>
  );
}