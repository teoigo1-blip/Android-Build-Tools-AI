/** Headers of every response. The CSP is apart: it needs a nonce for each page. */
export const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The page opens X in another window, so popups have to stay possible.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), midi=()" },
];

const MAPS = "https://tiles.openfreemap.org";
const GOOGLE = "https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com";

/** What a page may load and call. A new outside service has to be added here, or browsers block it. */
export function contentSecurityPolicy(nonce: string, { analytics = false, dev = false } = {}) {
  const google = analytics ? ` ${GOOGLE}` : "";
  return [
    "default-src 'self'",
    // Browsers that know 'strict-dynamic' ignore 'self': only scripts with the nonce run, and those they load.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    // React writes the colours of the page as style attributes, which cannot have a nonce.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: ${MAPS}${google}`,
    "font-src 'self'",
    `connect-src 'self' blob: ${MAPS} https://photon.komoot.io https://tiles.mapterhorn.com https://s3.amazonaws.com/elevation-tiles-prod/ https://s3.us-west-2.amazonaws.com/us-west-2.opendata.source.coop/abry-tudelft/${google}`,
    "worker-src 'self' blob:",
    // The noscript frame of Tag Manager is not used, and nothing else is embedded.
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join("; ");
}
