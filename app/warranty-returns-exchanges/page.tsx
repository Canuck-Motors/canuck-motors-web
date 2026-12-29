import { enabled as warrantyEnabled } from "@/lib/warranty";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Warranty, Returns & Exchanges | Canuck Motors",
  description:
    "Canuck Motors warranty, return and exchange information, including eligibility, timelines and same-day delivery restrictions.",
};

const Section = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <section className="rounded-[28px] border border-black/5 bg-white p-6 shadow-[0_14px_40px_rgba(0,0,0,0.05)] md:p-8">
    <h2 className="text-2xl font-black text-ink">{title}</h2>
    <div className="mt-4 space-y-3 text-sm leading-7 text-muted-foreground">{children}</div>
  </section>
);

export default function WarrantyReturnsExchangesPage() {
  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#fff7ed_0%,#ffffff_24%,#fafafa_100%)]">
      <div className="cm-container py-12 md:py-16">
        <p className="cm-eyebrow">Customer support</p>
        <h1 className="cm-section-title mt-3">Warranty, returns & exchanges</h1>
        <p className="mt-4 max-w-3xl text-base leading-7 text-muted-foreground">
          Everything you need to know about warranty support, returns and exchanges for Canuck Motors orders.
        </p>

        <div className="mt-8 rounded-[28px] border border-brand/15 bg-brand-tint/40 p-6 md:p-8">
          <p className="font-black text-ink">Important: Uber same-day delivery</p>
          <p className="mt-2 text-sm leading-7 text-muted-foreground">
            Orders placed using Uber same-day delivery are final sale and cannot be cancelled,
            returned or exchanged.
          </p>
        </div>

        <div className="mt-8 grid gap-6">
          <Section title="Returns">
            <p>
              Eligible standard-delivery orders may be returned within 30 days of delivery.
              Return eligibility is shown directly on the delivered order in your account.
            </p>
            <p>
              To request a return, open <Link href="/account/orders" className="font-bold text-brand hover:underline">My Orders</Link>,
              select the delivered order and choose the item you want to return. You may be asked
              for a reason, additional details and supporting photos.
            </p>
            <p>
              A return must be approved before it is sent back. Follow the return instructions
              shown in your account or provided by Canuck Motors. Items already included in an
              active return request cannot be submitted again.
            </p>
            <p>
              Refunds are processed after the applicable return review and approval steps.
              Approved refunds are issued back through the original payment method where supported.
            </p>
          </Section>

          <Section title="Exchanges">
            <p>
              Eligible products may be exchanged when an exchange is approved by Canuck Motors.
              Availability depends on the replacement product and inventory.
            </p>
            <p>
              If the replacement costs more, you may be asked to pay the difference. If it costs
              less, an eligible difference may be refunded to the original payment method.
            </p>
            <p>
              Uber same-day delivery orders are not eligible for exchanges.
            </p>
          </Section>

          <Section title="Warranty">
            {warrantyEnabled() && (
              <p>In <Link href="/account/orders" className="font-bold text-brand underline">My orders</Link>, register each part within seven days of delivery with vehicle details and an odometer photo. Open the registered part later to file a claim with fresh odometer and part photos and a short video. Sightengine screens original captures for possible AI generation. Contact us if you cannot submit. If a physical inspection is needed, we provide prepaid express postage. We cover express shipping for approved replacements.</p>
            )}
            <p>
              Warranty coverage depends on the product and any applicable manufacturer warranty.
              Warranty duration and coverage can therefore vary by part.
            </p>
            <p>
              If you believe a product is defective or has a warranty-related issue, contact us
              with your order number, part number, a description of the issue and supporting photos
              where relevant. We will review the claim and advise you of the applicable warranty process.
            </p>
            <p>
              Warranty coverage does not automatically include damage caused by misuse, incorrect
              installation, modification, accidents or normal wear where those circumstances are
              excluded by the applicable product or manufacturer warranty.
            </p>
          </Section>

          <Section title="Order cancellations">
            <p>
              Eligible standard-delivery orders can only be cancelled before they enter the delivery
              flow. Once an order is no longer eligible, the cancellation option will not appear in
              your account.
            </p>
            <p>
              Uber same-day delivery orders cannot be cancelled.
            </p>
          </Section>

          <Section title="Need help?">
            <p>
              For questions about a warranty claim, return or exchange, email{" "}
              <a href="mailto:contactus@canuckmotors.ca" className="font-bold text-brand hover:underline">
                contactus@canuckmotors.ca
              </a>{" "}
              or call{" "}
              <a href="tel:+16044450147" className="font-bold text-brand hover:underline">
                604-445-0147
              </a>.
            </p>
            <div className="pt-2">
              <Link href="/account/orders" className="cm-button-dark inline-flex">
                View my orders
              </Link>
            </div>
          </Section>
        </div>
      </div>
    </main>
  );
}
