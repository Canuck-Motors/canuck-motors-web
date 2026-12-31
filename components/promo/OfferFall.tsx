import FallingScene from "@/components/promo/FallingScene";
import { getActivePromo } from "@/lib/promo-store";

// The running offer's snow, leaves, bats or hearts over a page's dark header. Put it inside a `relative` header.
export default async function OfferFall() {
  const promo = await getActivePromo();
  if (!promo || promo.content.fall === "none") return null;
  return <FallingScene kind={promo.content.fall} endsAt={promo.ends_at} fromMenu={false} />;
}
