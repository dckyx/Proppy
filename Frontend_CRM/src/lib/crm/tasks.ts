/**
 * Wywołania API zadań CRM przez proxy Next (/api/crm/...).
 */

import type { Task } from "@/types/crm";
import { crmFetch } from "@/lib/crm/http";

export type CrmTask = Task;

type PaginatedTasks = {
  count: number;
  results: CrmTask[];
};

export function listTasks(
  params: {
    completed?: string | boolean | number;
    client?: number | string;
    property?: number | string;
    agent?: number | string;
    q?: string;
    /** Zakres terminu (ISO) — zadania bez terminu są pomijane. */
    due_from?: string;
    due_to?: string;
  } = {},
) {
  return crmFetch<PaginatedTasks>("tasks", { searchParams: params });
}

export function createTask(body: {
  title: string;
  description?: string;
  due_date?: string | null;
  is_completed?: boolean;
  client?: number | null;
  property?: number | null;
  agent?: number;
}) {
  return crmFetch<CrmTask>("tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function updateTask(
  id: number,
  body: Partial<{
    title: string;
    description: string;
    due_date: string | null;
    is_completed: boolean;
    client: number | null;
    property: number | null;
  }>,
) {
  return crmFetch<CrmTask>(`tasks/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function deleteTask(id: number) {
  return crmFetch<void>(`tasks/${id}`, { method: "DELETE" });
}
