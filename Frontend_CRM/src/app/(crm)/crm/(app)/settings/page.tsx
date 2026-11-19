/**
 * Ustawienia biura (admin) — kontakt, motyw WWW, SEO.
 */
"use client";

import { SOCIAL_LABELS, SOCIAL_NETWORKS } from "@/components/site/SocialIcons";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { RequireAdmin } from "@/components/crm/auth/RequireRole";
import { CrmPageHeader } from "@/components/crm/CrmPageHeader";
import { Save, Settings2 } from "@/components/crm/icons";
import { BrandingSection } from "@/components/crm/settings/BrandingSection";
import { ListingSettingsSection } from "@/components/crm/settings/ListingSettingsSection";
import { EmptyState, LoadingState, useToast } from "@/components/crm/ui";
import {
  getAgencySettings,
  updateAgencySettings,
  type AgencySettings,
} from "@/lib/crm/agency";
import { DEFAULT_THEME } from "@/lib/agency-settings";

function AgencySettingsForm() {
  const { error, success } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<AgencySettings | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getAgencySettings();
      setForm(data);
    } catch (e) {
      error(
        "Błąd",
        e instanceof Error ? e.message : "Nie udało się wczytać ustawień.",
      );
    } finally {
      setLoading(false);
    }
  }, [error]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Zapis całego formularza; zwraca true, gdy się udało. */
  async function saveSettings(current: AgencySettings): Promise<boolean> {
    try {
      const saved = await updateAgencySettings({
        name: current.name,
        nip: current.nip,
        email: current.email,
        phone: current.phone,
        address: current.address ?? "",
        social_links: current.social_links ?? {},
        theme_settings: current.theme_settings,
        seo_metadata: current.seo_metadata,
        listing_settings: current.listing_settings,
      });
      setForm(saved);
      return true;
    } catch (err) {
      error(
        "Błąd zapisu",
        err instanceof Error ? err.message : "Nie udało się zapisać.",
      );
      return false;
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    if (await saveSettings(form)) {
      success("Zapisano", "Ustawienia biura zaktualizowane.");
    }
    setSaving(false);
  }

  if (loading || !form) {
    return <LoadingState label="Ładowanie ustawień…" />;
  }

  const theme = { ...DEFAULT_THEME, ...form.theme_settings };
  const seo = form.seo_metadata || {};

  return (
    <section className="space-y-6">
      <CrmPageHeader
        title="Ustawienia biura"
        description="Kontakt, logo, kolory strony, oferty na stronie i SEO."
        icon={Settings2}
      />

      <form onSubmit={(e) => void onSubmit(e)} className="space-y-8">
        <fieldset className="space-y-3 rounded-agency border border-primary/10 p-4">
          <legend className="px-1 text-sm font-semibold text-primary">
            Kontakt
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["name", "Nazwa"],
                ["nip", "NIP"],
                ["email", "E-mail"],
                ["phone", "Telefon"],
                ["address", "Adres (stopka strony)"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="block space-y-1 text-xs">
                <span className="text-foreground/55">{label}</span>
                <input
                  value={form[key] ?? ""}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  className="w-full rounded-agency border border-primary/15 bg-background px-3 py-2 text-sm"
                />
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-3 rounded-agency border border-primary/10 p-4">
          <legend className="px-1 text-sm font-semibold text-primary">
            Media społecznościowe
          </legend>
          <p className="text-xs text-foreground/55">
            Ikony z linkami pojawią się w stopce strony biura. Zostaw pole
            puste, aby ukryć daną sieć.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {SOCIAL_NETWORKS.map((key) => (
              <label key={key} className="block space-y-1 text-xs">
                <span className="text-foreground/55">{SOCIAL_LABELS[key]}</span>
                <input
                  type="url"
                  inputMode="url"
                  placeholder="https://"
                  value={form.social_links?.[key] ?? ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      social_links: {
                        ...(form.social_links ?? {}),
                        [key]: e.target.value,
                      },
                    })
                  }
                  className="w-full rounded-agency border border-primary/15 bg-background px-3 py-2 text-sm"
                />
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-3 rounded-agency border border-primary/10 p-4">
          <legend className="px-1 text-sm font-semibold text-primary">
            Motyw (WWW)
          </legend>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ["primary_color", "Primary"],
                ["secondary_color", "Secondary"],
                ["accent_color", "Accent"],
                ["background_color", "Tło"],
                ["text_color", "Tekst"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="block space-y-1 text-xs">
                <span className="text-foreground/55">{label}</span>
                <div className="flex gap-2">
                  <input
                    type="color"
                    value={theme[key] || "#000000"}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        theme_settings: {
                          ...form.theme_settings,
                          [key]: e.target.value,
                        },
                      })
                    }
                    className="h-9 w-10 cursor-pointer rounded border border-primary/15 bg-transparent"
                  />
                  <input
                    value={theme[key] || ""}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        theme_settings: {
                          ...form.theme_settings,
                          [key]: e.target.value,
                        },
                      })
                    }
                    className="min-w-0 flex-1 rounded-agency border border-primary/15 bg-background px-3 py-2 text-sm font-mono"
                  />
                </div>
              </label>
            ))}
            <BrandingSection
              theme={form.theme_settings}
              onChange={(logos) =>
                setForm({
                  ...form,
                  theme_settings: { ...form.theme_settings, ...logos },
                })
              }
            />
          </div>
        </fieldset>

        <fieldset className="space-y-3 rounded-agency border border-primary/10 p-4">
          <legend className="px-1 text-sm font-semibold text-primary">
            Oferty na stronie
          </legend>
          <ListingSettingsSection
            value={form.listing_settings}
            onChange={(listing_settings) =>
              setForm({ ...form, listing_settings })
            }
            logoUrl={form.theme_settings.logo_url}
            watermarkImageUrl={form.theme_settings.watermark_image_url}
            onWatermarkImage={(logos) =>
              setForm({
                ...form,
                theme_settings: { ...form.theme_settings, ...logos },
              })
            }
            onSaveBeforeApply={() => saveSettings(form)}
          />
        </fieldset>

        <fieldset className="space-y-3 rounded-agency border border-primary/10 p-4">
          <legend className="px-1 text-sm font-semibold text-primary">
            SEO
          </legend>
          <label className="block space-y-1 text-xs">
            <span className="text-foreground/55">Tytuł</span>
            <input
              value={seo.title ?? ""}
              onChange={(e) =>
                setForm({
                  ...form,
                  seo_metadata: { ...form.seo_metadata, title: e.target.value },
                })
              }
              className="w-full rounded-agency border border-primary/15 bg-background px-3 py-2 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-foreground/55">Opis</span>
            <textarea
              value={seo.description ?? ""}
              onChange={(e) =>
                setForm({
                  ...form,
                  seo_metadata: {
                    ...form.seo_metadata,
                    description: e.target.value,
                  },
                })
              }
              rows={3}
              className="w-full rounded-agency border border-primary/15 bg-background px-3 py-2 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-foreground/55">OG image URL</span>
            <input
              value={seo.og_image_url ?? ""}
              onChange={(e) =>
                setForm({
                  ...form,
                  seo_metadata: {
                    ...form.seo_metadata,
                    og_image_url: e.target.value || null,
                  },
                })
              }
              className="w-full rounded-agency border border-primary/15 bg-background px-3 py-2 text-sm"
            />
          </label>
        </fieldset>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-agency bg-primary px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
        >
          <Save size={16} strokeWidth={1.75} aria-hidden />
          {saving ? "Zapisywanie…" : "Zapisz ustawienia"}
        </button>
      </form>
    </section>
  );
}

export default function CrmSettingsPage() {
  return (
    <RequireAdmin
      fallback={
        <EmptyState
          title="Brak dostępu"
          description="Ustawienia biura są dostępne tylko dla administratora."
          icon={Settings2}
        />
      }
    >
      <AgencySettingsForm />
    </RequireAdmin>
  );
}
