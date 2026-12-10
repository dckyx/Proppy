import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/** Pliki z S3 (przeglądarka dostaje podpisane linki https na domenę amazonaws.com, np. s3.eu-central-1.amazonaws.com) */
const S3_ORIGIN = "https://*.amazonaws.com";

/** Content-Security-Policy, czyli ograniczenia tego, skąd strona może ładować skrypty i ramki */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://challenges.cloudflare.com https://www.clarity.ms https://scripts.clarity.ms`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${S3_ORIGIN} https: http:`,
  `media-src 'self' data: blob: ${S3_ORIGIN} https: http:`,
  "font-src 'self' data:",
  `connect-src 'self' ${S3_ORIGIN} https://challenges.cloudflare.com https://*.clarity.ms https://c.bing.com${isDev ? " ws: wss:" : ""}`,
  `frame-src 'self' ${S3_ORIGIN} https://challenges.cloudflare.com https://www.openstreetmap.org`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

// podstawowe nagłówki bezpieczeństwa dla wszystkich odpowiedzi
const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(self), payment=()",
  },
];

const nextConfig: NextConfig = {
  // mniejszy obraz Dockera (kopiujemy .next/standalone)
  output: "standalone",
  // nie zdradzamy w nagłówku, jakiej technologii używamy
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
