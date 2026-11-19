import { FileText, TriangleAlert } from "@/components/crm/icons";
import type { CrmContract } from "@/lib/crm/contracts";

/** Link do pliku umowy albo ostrzeżenie, że pliku brakuje. */
export function ContractFileLink({ contract }: { contract: CrmContract }) {
  if (!contract.file_url) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
        <TriangleAlert size={14} strokeWidth={1.75} aria-hidden />
        Brak pliku umowy
      </span>
    );
  }
  return (
    <a
      href={contract.file_url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex max-w-[16rem] items-center gap-1.5 text-xs font-medium text-primary hover:underline"
    >
      <FileText size={14} strokeWidth={1.75} aria-hidden className="shrink-0" />
      <span className="truncate">{contract.file_name || "Otwórz plik"}</span>
    </a>
  );
}
