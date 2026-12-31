import Link from "next/link";
import { connection } from "next/server";
import { Lock, PackageCheck, ShoppingBag } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { isAmazonRedirectOn } from "@/lib/fulfillment-mode";
import { loadReviewer } from "@/lib/product-reviews";
import ReviewForm from "@/components/reviews/ReviewForm";

const Note = ({ icon: Icon, children }: { icon: typeof Lock; children: React.ReactNode }) => (
  <p className="flex items-start gap-2.5 text-sm leading-6 text-white/70">
    <Icon className="mt-1 h-4 w-4 shrink-0 text-white/45" aria-hidden="true" />
    <span>{children}</span>
  </p>
);

// Who may write: only a customer who received this part from us, and only while we sell on our own site.
// When buying happens on Amazon, everyone can read and nobody can write.
export default async function ReviewGate({ productId }: { productId: number }) {
  await connection(); // different for every visitor, so never prerendered
  const supabase = await createClient();
  const [redirect, { data }] = await Promise.all([isAmazonRedirectOn(), supabase.auth.getUser()]);
  if (redirect) return <Note icon={ShoppingBag}>This part is sold on Amazon. You can read what buyers say about it here.</Note>;

  const reviewer = data.user ? await loadReviewer(data.user.id, productId) : null;
  // Signed in, but the reviews table is missing or could not be read: do not blame the customer
  if (data.user && !reviewer) return <Note icon={Lock}>Writing reviews is not available right now. Please try again later.</Note>;
  if (reviewer?.state === "delivered") return <ReviewForm productId={productId} name={reviewer.name} mine={reviewer.mine} />;
  if (reviewer?.state === "waiting") return <Note icon={PackageCheck}>Thanks for your order! You can review this part once it is delivered.</Note>;
  return <Note icon={Lock}>Only customers who bought this part from us can review it.{!data.user && <> Is that you? <Link href="/login" className="font-bold text-white underline underline-offset-4 hover:text-amber-300">Log in</Link></>}</Note>;
}
