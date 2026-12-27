import Script from "next/script";

// Google tracking. Set NEXT_PUBLIC_GA_MEASUREMENT_ID to either:
//  - a Google Tag Manager container ID (GTM-XXXXXXX), or
//  - a Google Analytics 4 measurement ID (G-XXXXXXXXXX).
// Nothing loads when it is empty, so local development and previews send no data unless the ID is added there.
export default function GoogleAnalytics() {
  const id = (process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "").trim();

  if (/^GTM-[A-Z0-9]+$/i.test(id)) {
    return (
      <>
        <Script id="google-tag-manager" strategy="afterInteractive">
          {`window.dataLayer=window.dataLayer||[];window.dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});`}
        </Script>
        <Script src={`https://www.googletagmanager.com/gtm.js?id=${id}`} strategy="afterInteractive" />
      </>
    );
  }

  if (/^G-[A-Z0-9]+$/i.test(id)) {
    return (
      <>
        <Script src={`https://www.googletagmanager.com/gtag/js?id=${id}`} strategy="afterInteractive" />
        <Script id="google-analytics" strategy="afterInteractive">
          {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${id}');`}
        </Script>
      </>
    );
  }

  return null;
}
