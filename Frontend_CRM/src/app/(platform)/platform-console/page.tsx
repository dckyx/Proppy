import type { Metadata } from "next";
import { PlatformConsole } from "@/components/platform/PlatformConsole";
import { SaasThemeProvider } from "@/lib/platform/saas-theme";

// ta strona jest nie do indeksowania i nie ma do niej linków z reszty serwisu
export const metadata: Metadata = {
  title: "Panel platformy",
  robots: { index: false, follow: false, nocache: true },
  icons: {
    icon: [
      {
        url: "/brand/proppy-mark-light.svg",
        type: "image/svg+xml",
        media: "(prefers-color-scheme: light)",
      },
      {
        url: "/brand/proppy-mark-dark.svg",
        type: "image/svg+xml",
        media: "(prefers-color-scheme: dark)",
      },
    ],
  },
};

export default function PlatformConsolePage() {
  return (
    <SaasThemeProvider>
      <PlatformConsole />
    </SaasThemeProvider>
  );
}
