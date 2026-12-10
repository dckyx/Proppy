import { FileText, TriangleAlert } from "@/components/crm/icons";
import type { CrmContract } from "@/lib/crm/contracts";
import { formatDateTimeWarsaw } from "@/lib/crm/pipeline-labels";

/** Link do pliku umowy albo ostrzeżenie, że pliku brakuje */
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

/** Kto i kiedy wgrał plik umowy oraz kto go ostatnio zmienił */
export function ContractFileMeta({ contract }: { contract: CrmContract }) {
  if (!contract.file_name) return null;
  const who = (name?: string | null) => name || "nieznany użytkownik";
  return (
    <dl className="mb-4 space-y-0.5 text-xs text-foreground/60">
      {contract.file_uploaded_at ? (
        <div>
          <dt className="inline font-medium">Wgrał(a): </dt>
          <dd className="inline">
            {who(contract.file_uploaded_by_name)},{" "}
            {formatDateTimeWarsaw(contract.file_uploaded_at)}
          </dd>
        </div>
      ) : null}
      {contract.file_modified_at ? (
        <div>
          <dt className="inline font-medium">Ostatnia modyfikacja: </dt>
          <dd className="inline">
            {formatDateTimeWarsaw(contract.file_modified_at)},{" "}
            {who(contract.file_modified_by_name)}
          </dd>
        </div>
      ) : null}
    </dl>
  );
}
