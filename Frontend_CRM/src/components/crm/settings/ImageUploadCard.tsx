/** Karta wgrywania pojedynczej grafiki biura (logo albo grafika znaku wodnego). */
"use client";

import { useRef, useState } from "react";
import { Loader2 } from "@/components/crm/icons";
import { buttonClass, useToast } from "@/components/crm/ui";
import {
  deleteAgencyLogo,
  uploadAgencyLogo,
  type LogoKind,
} from "@/lib/crm/agency";
import type { AgencyThemeSettings } from "@/types/agency";

type Props = {
  kind: LogoKind;
  title: string;
  hint: string;
  url: string | null | undefined;
  onChange: (theme: AgencyThemeSettings) => void;
  compact?: boolean;
};

export function ImageUploadCard({
  kind,
  title,
  hint,
  url,
  onChange,
  compact,
}: Props) {
  const { success, error } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [removeWhite, setRemoveWhite] = useState(false);

  async function pick(file: File | null) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      error("Zbyt duży plik", "Grafika może mieć do 5 MB.");
      return;
    }
    setBusy(true);
    try {
      const { theme_settings } = await uploadAgencyLogo(
        kind,
        file,
        removeWhite,
      );
      onChange(theme_settings);
      success(
        "Wgrano",
        removeWhite
          ? "Grafika zapisana, białe tło usunięte."
          : "Grafika została zapisana.",
      );
    } catch (e) {
      error("Nie wgrano", e instanceof Error ? e.message : "Spróbuj ponownie.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function stripWhite() {
    setBusy(true);
    try {
      const { theme_settings } = await uploadAgencyLogo(kind, null, true);
      onChange(theme_settings);
      success("Gotowe", "Białe tło zostało usunięte (tło jest przezroczyste).");
    } catch (e) {
      error(
        "Nie usunięto tła",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      const { theme_settings } = await deleteAgencyLogo(kind);
      onChange(theme_settings);
      success("Usunięto", "Grafika została usunięta.");
    } catch (e) {
      error(
        "Nie usunięto",
        e instanceof Error ? e.message : "Spróbuj ponownie.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-agency border border-primary/10 p-4">
      <div>
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="mt-0.5 text-xs text-foreground/50">{hint}</p>
      </div>
      <div
        className={[
          "flex items-center justify-center rounded-agency border border-dashed border-primary/20 bg-[repeating-conic-gradient(#0000000a_0%_25%,transparent_0%_50%)] bg-[length:16px_16px]",
          compact ? "h-20" : "h-28",
        ].join(" ")}
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt={title}
            className="max-h-[85%] max-w-[85%] object-contain"
          />
        ) : (
          <span className="text-xs text-foreground/40">Nie wgrano</span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className={buttonClass("secondary", "sm")}
        >
          {busy ? (
            <Loader2 size={14} className="animate-spin" aria-hidden />
          ) : null}
          {url ? "Zmień" : "Wgraj"}
        </button>
        {url ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void stripWhite()}
            className={buttonClass("secondary", "sm")}
            title="Zamienia białe tło wokół znaku na przezroczyste. Białe elementy wewnątrz znaku zostają."
          >
            Usuń białe tło
          </button>
        ) : null}
        {url ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void remove()}
            className={buttonClass("ghost", "sm")}
          >
            Usuń
          </button>
        ) : null}
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => void pick(e.target.files?.[0] ?? null)}
        />
      </div>
      <label className="flex items-center gap-2 text-xs text-foreground/70">
        <input
          type="checkbox"
          checked={removeWhite}
          onChange={(e) => setRemoveWhite(e.target.checked)}
        />
        Usuń białe tło przy wgrywaniu
      </label>
      <p className="text-[11px] text-foreground/40">
        PNG (najlepiej z przezroczystym tłem), JPG lub WebP, do 5 MB.
      </p>
    </div>
  );
}
