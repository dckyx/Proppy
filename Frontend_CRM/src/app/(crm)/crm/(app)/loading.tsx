import { TableSkeleton } from "@/components/crm/ui";

export default function CrmLoading() {
  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <span className="sr-only">Ładowanie CRM…</span>
      <div className="h-8 w-48 animate-pulse rounded-agency bg-primary/10" />
      <TableSkeleton rows={6} />
    </div>
  );
}
