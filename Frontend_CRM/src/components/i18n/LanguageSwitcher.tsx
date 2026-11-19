/**
 * Przełącznik języka — segment PL | ENG (bez listy i bez flag).
 */
"use client";

import { useRouter } from "next/navigation";
import { LOCALES, LOCALE_SHORT, useLocale, type Locale } from "@/lib/i18n";

type LanguageSwitcherProps = {
  variant?: "light" | "dark" | "muted";
  className?: string;
};

const VARIANT: Record<
  NonNullable<LanguageSwitcherProps["variant"]>,
  { shell: string; idle: string; active: string }
> = {
  light: {
    shell:
      "border-stone-200 bg-white/90 dark:border-stone-700 dark:bg-stone-900",
    idle: "text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-100",
    active: "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900",
  },
  dark: {
    shell: "border-background/25 bg-background/10",
    idle: "text-background/55 hover:text-background",
    active: "bg-background text-primary",
  },
  muted: {
    shell: "border-primary/15 bg-background",
    idle: "text-foreground/50 hover:text-primary",
    active: "bg-primary text-background",
  },
};

export function LanguageSwitcher({
  variant = "muted",
  className = "",
}: LanguageSwitcherProps) {
  const { locale, setLocale, t } = useLocale();
  const router = useRouter();
  const styles = VARIANT[variant];

  function choose(code: Locale) {
    if (code === locale) return;
    setLocale(code);
    router.refresh();
  }

  return (
    <div
      role="group"
      aria-label={t("lang.label")}
      className={[
        "inline-flex items-center gap-0.5 rounded-agency border p-0.5",
        styles.shell,
        className,
      ].join(" ")}
    >
      {LOCALES.map((code) => {
        const active = code === locale;
        return (
          <button
            key={code}
            type="button"
            aria-pressed={active}
            aria-label={t(`lang.${code}`)}
            onClick={() => choose(code)}
            className={[
              "min-w-[2.5rem] rounded-md px-2.5 py-1 text-xs font-semibold tracking-wide transition",
              active ? styles.active : styles.idle,
            ].join(" ")}
          >
            {LOCALE_SHORT[code]}
          </button>
        );
      })}
    </div>
  );
}
