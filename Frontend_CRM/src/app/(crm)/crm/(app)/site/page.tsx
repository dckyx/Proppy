/** Edytor strony publicznej biura */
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
        description="Edytor strony biura"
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
