"use client";

import { openCookieSettings } from "@/lib/privacy/cookie-consent";

export function OpenCookieSettings({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  return (
    <button type="button" onClick={openCookieSettings} className={className}>
      {label}
    </button>
  );
}
