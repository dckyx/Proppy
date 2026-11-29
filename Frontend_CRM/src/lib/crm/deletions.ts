/**
 * Wnioski o usunięcie klienta (agent prosi, administrator zatwierdza)
 * oraz potwierdzenie usunięcia konta linkiem z e-maila.
 */

import { crmFetch } from "@/lib/crm/http";

export type ClientDeletionRequest = {
  id: number;
  client_id: number;
  label: string;
  requested_by: string;
  created_at: string;
};

export function listClientDeletionRequests() {
  return crmFetch<{ count: number; results: ClientDeletionRequest[] }>(
    "deletion-requests",
  );
}

export function decideClientDeletion(
  id: number,
  decision: "approve" | "reject",
) {
  return crmFetch<{ id: number; status: string }>(
    `deletion-requests/${id}/${decision}`,
    { method: "POST" },
  );
}

export function getAccountDeletionInfo(token: string) {
  return crmFetch<{ label: string; offers: number; expires_at: string }>(
    "users/deletion-confirm",
    { searchParams: { token } },
  );
}

export function confirmAccountDeletion(token: string) {
  return crmFetch<{ deleted: number; reassigned: number }>(
    "users/deletion-confirm",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    },
  );
}
