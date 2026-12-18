'use client';

import { useEffect } from 'react';
import Script from 'next/script';
import {
  GA_MEASUREMENT_ID,
  GOOGLE_ADS_ID,
  META_PIXEL_ID,
  captureUtmFromUrl,
} from '../lib/analytics';

export function AnalyticsScripts() {
  useEffect(() => {
    captureUtmFromUrl();
  }, []);

  const primaryGoogleTagId = GA_MEASUREMENT_ID || GOOGLE_ADS_ID;

  return (
    <>
      {META_PIXEL_ID ? (
        <Script
          id="cestavoa-meta-pixel"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              !function(f,b,e,v,n,t,s)
              {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
              n.callMethod.apply(n,arguments):n.queue.push(arguments)};
              if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
              n.queue=[];t=b.createElement(e);t.async=!0;
              t.src=v;s=b.getElementsByTagName(e)[0];
              s.parentNode.insertBefore(t,s)}(window, document,'script',
              'https://connect.facebook.net/en_US/fbevents.js');
              fbq('init', ${JSON.stringify(META_PIXEL_ID)});
              fbq('track', 'PageView');
            `,
          }}
        />
      ) : null}

      {primaryGoogleTagId ? (
        <>
          <Script
            id="cestavoa-gtag-src"
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(primaryGoogleTagId)}`}
            strategy="afterInteractive"
          />
          <Script
            id="cestavoa-gtag-init"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                window.gtag = gtag;
                gtag('js', new Date());
                ${GA_MEASUREMENT_ID ? `gtag('config', ${JSON.stringify(GA_MEASUREMENT_ID)});` : ''}
                ${GOOGLE_ADS_ID ? `gtag('config', ${JSON.stringify(GOOGLE_ADS_ID)});` : ''}
              `,
            }}
          />
        </>
      ) : null}
    </>
  );
}
