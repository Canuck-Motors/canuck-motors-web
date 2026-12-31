import { Suspense } from "react";
import ReviewGate from "@/components/reviews/ReviewGate";
import ReviewsBoard from "@/components/reviews/ReviewsBoard";
import type { ReviewView } from "@/lib/review-rules";

// Reviews for one part: our own customers' and Amazon.ca's. Everyone reads; ReviewGate decides who writes.
export default function ProductReviews({ productId, sku, reviews }: { productId: number; sku: string | null; reviews: ReviewView[] }) {
  return (
    <ReviewsBoard sku={sku} reviews={reviews}>
      <Suspense fallback={<div className="h-12 animate-pulse rounded-2xl bg-white/5" />}>
        <ReviewGate productId={productId} />
      </Suspense>
    </ReviewsBoard>
  );
}
