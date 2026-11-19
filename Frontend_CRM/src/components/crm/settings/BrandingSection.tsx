/**
 * Jedno logo biura: nagłówek strony (lewy górny róg), favicon i raporty PDF.
 * Plik wgrywa się od razu (osobny endpoint, trafia na S3) - nie czeka na
 * przycisk „Zapisz ustawienia”.
 */
"use client";

import { ImageUploadCard } from "@/components/crm/settings/ImageUploadCard";
import type { AgencyThemeSettings } from "@/types/agency";

type Props = {
  theme: AgencyThemeSettings;
  onChange: (theme: AgencyThemeSettings) => void;
};

export function BrandingSection({ theme, onChange }: Props) {
  return (
    <div className="sm:col-span-2 lg:col-span-3">
      <ImageUploadCard
        kind="logo"
        title="Logo biura"
        hint="Pokazywane w lewym górnym rogu strony, jako ikona karty przeglądarki (favicon) i w nagłówku raportów PDF. Bez logo strona pokaże pierwszą literę i nazwę biura."
        url={theme.logo_url}
        onChange={onChange}
      />
    </div>
  );
}
