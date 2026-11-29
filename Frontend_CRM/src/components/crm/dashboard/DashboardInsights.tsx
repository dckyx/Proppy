/**
 * Sekcje analityczne pulpitu: ranking, gorące oferty i grafik.
 */
"use client";

import { useCurrentUser } from "@/components/crm/auth/AuthProvider";
import { isAdmin } from "@/lib/auth/types";
import { HotOffersSection } from "./insights/HotOffersSection";
import { RankingSection } from "./insights/RankingSection";
import { ScheduleSection } from "./insights/ScheduleSection";

export function DashboardInsights() {
  const { user } = useCurrentUser();
  const admin = isAdmin(user);

  return (
    <div className="space-y-6">
      {admin ? <RankingSection /> : null}
      <HotOffersSection admin={admin} />
      <ScheduleSection admin={admin} />
    </div>
  );
}
