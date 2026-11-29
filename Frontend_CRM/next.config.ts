import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Content-Security-Policy. Next.js wstawia skrypty inline, więc script-src ma
 * 'unsafe-inline'; reszta ogranicza, skąd wolno ładować skrypty zewnętrzne,
 * ramki i połączenia (Turnstile, Clarity, mapy OpenStreetMap) oraz blokuje
 * obiekty, <base> i osadzanie strony w cudzych ramkach.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://challenges.cloudflare.com https://www.clarity.ms https://scripts.clarity.ms`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https: http:",
  "media-src 'self' data: blob: https: http:",
  "font-src 'self' data:",
  `connect-src 'self' https://challenges.cloudflare.com https://*.clarity.ms https://c.bing.com${isDev ? " ws: wss:" : ""}`,
  "frame-src 'self' https://challenges.cloudflare.com https://www.openstreetmap.org",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

// Podstawowe nagłówki bezpieczeństwa dla wszystkich odpowiedzi.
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
  // Mniejszy obraz Docker (kopiujemy .next/standalone)
  output: "standalone",
  // Nie zdradzamy technologii w nagłówku odpowiedzi.
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
