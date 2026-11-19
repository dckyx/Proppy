import type { BadgeTone } from "@/components/crm/ui";
import type { ViewingStatus } from "@/types/crm";

export const VIEWING_STATUS_TONES: Record<ViewingStatus, BadgeTone> = {
  scheduled: "info",
  completed: "success",
  cancelled: "neutral",
  offer: "accent",
};
