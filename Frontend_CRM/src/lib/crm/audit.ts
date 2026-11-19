/**
 * API dziennika audytu (/api/crm/audit-logs/).
 */

import type { AuditLog } from "@/types/ops";
import { crmFetch } from "@/lib/crm/http";

export type CrmAuditLog = AuditLog & {
  actor_label?: string;
};

type PaginatedAuditLogs = {
  count: number;
  results: CrmAuditLog[];
};

export function listAuditLogs(
  params: {
    entity_type?: string;
    entity_id?: number | string;
    user?: number | string;
  } = {},
) {
  return crmFetch<PaginatedAuditLogs>("audit-logs", { searchParams: params });
}
