/** Jedno logo biura: nagłówek strony, favicon i raporty PDF */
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
        hint="Strona, favicon i raporty PDF"
        url={theme.logo_url}
        onChange={onChange}
      />
    </div>
  );
}
