/**
 * Edytor strony publicznej biura — podgląd na żywo, drag & drop, motywy.
 */
"use client";

import { RequireAdmin } from "@/components/crm/auth/RequireRole";
import { CrmPageHeader } from "@/components/crm/shell/CrmPageHeader";
import { SiteEditor } from "@/components/crm/site-editor/SiteEditor";
import { LayoutTemplate } from "@/components/crm/icons";
import { EmptyState } from "@/components/crm/ui";

function SiteEditorPageInner() {
  return (
    <section className="space-y-4">
      <CrmPageHeader
        title="Strona WWW"
        description="Edytuj strony biura z podglądem na żywo. Zmiany pojawią się na stronie po kliknięciu „Opublikuj”."
        icon={LayoutTemplate}
      />
      <SiteEditor />
    </section>
  );
}

export default function CrmSiteEditorPage() {
  return (
    <RequireAdmin
      fallback={
        <EmptyState
          title="Brak dostępu"
          description="Edycja strony WWW jest dostępna tylko dla administratora biura."
          icon={LayoutTemplate}
        />
      }
    >
      <SiteEditorPageInner />
    </RequireAdmin>
  );
}
