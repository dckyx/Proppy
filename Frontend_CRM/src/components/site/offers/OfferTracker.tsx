/**
 * Działa tylko po zgodzie na cookies analityczne: zlicza wyświetlenie oferty
 * (anonimowy identyfikator w cookie proppy_vid) i zapisuje ją na liście „ostatnio oglądane”.
 * Bez zgody nie robi nic i nie zapisuje niczego na urządzeniu.
 */
"use client";

import { useEffect } from "react";
import { useStoredConsent } from "@/lib/privacy/cookie-consent";
import { clearRecent, recordRecent } from "@/lib/site/favorites";
import { clearVisitorId, getOrCreateVisitorId } from "@/lib/privacy/visitor";

export function OfferTracker({ propertyId }: { propertyId: number }) {
  const { ready, consent } = useStoredConsent();
  const allowed = ready && consent?.analytics === true;

  useEffect(() => {
    if (!ready) return;
    if (!allowed) {
      // Zgoda cofnięta lub nieudzielona: usuwamy to, co zapisaliśmy wcześniej.
      clearVisitorId();
      clearRecent();
      return;
    }
    recordRecent(propertyId);
    void fetch("/api/public/views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ property: propertyId, visitor: getOrCreateVisitorId() }),
      keepalive: true,
    }).catch(() => undefined);
  }, [ready, allowed, propertyId]);

  return null;
}
