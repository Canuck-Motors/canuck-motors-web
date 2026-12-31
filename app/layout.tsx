import type { Metadata } from "next";
import { Suspense } from "react";
import Script from "next/script";
import Header from "@/components/Header";
import Navbar from "@/components/Navbar";
import FallingScene from "@/components/promo/FallingScene";
import PromoBar from "@/components/promo/PromoBar";
import PromoSync from "@/components/promo/PromoSync";
import { getActivePromo } from "@/lib/promo-store";
import MiniCart from "@/components/MiniCart";
import Footer from "@/components/Footer";
import { Outfit } from "next/font/google";
import ChatLauncher from "@/components/chat/ChatLauncher";
import FrenchRuntime from "@/components/i18n/FrenchRuntime";
import GoogleAnalytics from "@/components/GoogleAnalytics";
import { LANG_BOOT_SCRIPT } from "@/lib/i18n/lang";
import "./globals.css";

const defaultUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

// Tells Google and AI tools who we are, and how the site search works.
const siteJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${defaultUrl}/#organization`,
      name: "Canuck Motors",
      url: defaultUrl,
      logo: `${defaultUrl}/logo/Canuck-Motors.png`,
      email: "contactus@canuckmotors.ca",
      description:
        "Canadian aftermarket auto parts brand: ceramic brake pads, water pumps and timing belt kits made to OE fit.",
      areaServed: "CA",
    },
    {
      "@type": "WebSite",
      "@id": `${defaultUrl}/#website`,
      url: defaultUrl,
      name: "Canuck Motors",
      publisher: { "@id": `${defaultUrl}/#organization` },
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${defaultUrl}/products/search/{search_term_string}` },
        "query-input": "required name=search_term_string",
      },
    },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(defaultUrl),

  title: {
    default: "Canuck Motors | North America's Automotive Parts Experts",
    template: "%s | Canuck Motors",
  },

  description:
    "Find compatible automotive parts by year, manufacturer, model, engine, and trim at Canuck Motors.",

  robots: {
    index: true,
    follow: true,
  },
};

const outfit = Outfit({
  variable: "--font-sans",
  display: "swap",
  subsets: ["latin"],
});

// The running offer, above the header on every page
async function OfferBar() {
  const promo = await getActivePromo();
  return promo?.show_sign ? <PromoBar promo={promo} /> : null;
}

async function SiteFooter() {
  const promo = await getActivePromo();
  const falling = promo && promo.content.fall !== "none" ? (
    <FallingScene kind={promo.content.fall} endsAt={promo.ends_at} fromMenu={false} more />
  ) : null;
  return <Footer falling={falling} />;
}

// Axel wears the running event's colours
async function AxelChat() {
  const promo = await getActivePromo();
  return (
    <>
      <PromoSync shown={promo ? `${promo.id} ${promo.updated_at}` : ""} />
      <ChatLauncher promo={promo} />
    </>
  );
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* French visitors: set lang and hide the page until it is translated (max 1.5 s) */}
        <Script id="lang-boot" strategy="beforeInteractive">{LANG_BOOT_SCRIPT}</Script>
      </head>
      <body className={`${outfit.variable} ${outfit.className} antialiased`}>
  <Suspense fallback={null}>
    <OfferBar />
  </Suspense>
  {/* Header reads the current path (usePathname), so it must stream in */}
  <Suspense fallback={<div className="h-20" aria-hidden="true" />}>
    <Header />
  </Suspense>
  <Navbar />
  {children}
  <Suspense fallback={null}>
    <SiteFooter />
  </Suspense>
  <MiniCart />
  <Suspense fallback={null}>
    <AxelChat />
  </Suspense>
  <FrenchRuntime />
  <GoogleAnalytics />
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd) }} />
</body>
    </html>
  );
}
