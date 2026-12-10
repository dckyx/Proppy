"use client";

import { Mail, Phone } from "lucide-react";
import type { AgencyPublicProfile } from "@/types";

type ContactStripProps = {
  agency: AgencyPublicProfile;
};

/** Wąski pasek nad nagłówkiem z telefonem i e-mailem biura */
export function ContactStrip({ agency }: ContactStripProps) {
  const phone = agency.phone?.trim();
  const email = agency.email?.trim();
  if (!phone && !email) return null;

  return (
    <div className="site-strip bg-primary text-background/85">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-1.5 text-xs sm:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1">
          {phone ? (
            <a
              href={`tel:${phone.replace(/\s/g, "")}`}
              className="inline-flex items-center gap-1.5 transition hover:text-accent"
            >
              <Phone size={13} strokeWidth={1.75} aria-hidden />
              <span>{phone}</span>
            </a>
          ) : null}
          {email ? (
            <a
              href={`mailto:${email}`}
              className="inline-flex min-w-0 items-center gap-1.5 transition hover:text-accent"
            >
              <Mail size={13} strokeWidth={1.75} aria-hidden />
              <span className="truncate">{email}</span>
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}
