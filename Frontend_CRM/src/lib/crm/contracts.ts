/**
 * Wywołania API umów CRM przez proxy Next (/api/crm/...).
 */

import type {
  AgencyContract,
  CommissionType,
  ContractClientRole,
  ContractStatus,
  ContractType,
} from "@/types/crm";
import { crmFetch } from "@/lib/crm/http";

export type CrmContract = AgencyContract;

type PaginatedContracts = {
  count: number;
  results: CrmContract[];
};

type ContractWriteBody = {
  client: number;
  property?: number | null;
  agent?: number;
  contract_type: ContractType | string;
  client_role: ContractClientRole | string;
  commission_type: CommissionType | string;
  commission_value: number;
  start_date: string;
  end_date?: string | null;
  status?: ContractStatus | string;
};

export function listContracts(
  params: {
    status?: string;
    client?: number | string;
    property?: number | string;
    agent?: number | string;
    q?: string;
  } = {},
) {
  return crmFetch<PaginatedContracts>("contracts", { searchParams: params });
}

export function getContract(id: number) {
  return crmFetch<CrmContract>(`contracts/${id}`);
}

export function createContract(body: ContractWriteBody) {
  return crmFetch<CrmContract>("contracts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function updateContract(id: number, body: Partial<ContractWriteBody>) {
  return crmFetch<CrmContract>(`contracts/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function deleteContract(id: number) {
  return crmFetch<void>(`contracts/${id}`, { method: "DELETE" });
}

export function changeContractStatus(id: number, status: string) {
  return crmFetch<CrmContract>(`contracts/${id}/status`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
}

/** Wgrywa (albo podmienia) skan / PDF podpisanej umowy. */
export function uploadContractFile(id: number, file: File) {
  const fd = new FormData();
  fd.append("file", file);
  return crmFetch<CrmContract>(`contracts/${id}/file`, {
    method: "POST",
    body: fd,
  });
}

export function deleteContractFile(id: number) {
  return crmFetch<CrmContract>(`contracts/${id}/file`, { method: "DELETE" });
}
