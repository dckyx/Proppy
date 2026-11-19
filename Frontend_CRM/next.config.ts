import type { NextConfig } from "next";

// Podstawowe nagłówki bezpieczeństwa dla wszystkich odpowiedzi.
const securityHeaders = [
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
