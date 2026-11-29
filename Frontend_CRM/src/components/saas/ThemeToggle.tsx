"use client";

import { useSaasTheme, type SaasTheme } from "@/lib/platform/saas-theme";

const cycle: SaasTheme[] = ["light", "dark", "system"];

const labels: Record<SaasTheme, string> = {
  light: "Motyw jasny (kliknij, aby zmienić)",
  dark: "Motyw ciemny (kliknij, aby zmienić)",
  system: "Motyw systemowy (kliknij, aby zmienić)",
};

function SunIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

function MoonIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M21 14.5A8.5 8.5 0 1 1 9.5 3a7 7 0 0 0 11.5 11.5Z" />
    </svg>
  );
}

function SystemIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  );
}

export function ThemeToggle() {
  const { theme, setTheme } = useSaasTheme();

  function nextTheme() {
    const i = cycle.indexOf(theme);
    setTheme(cycle[(i + 1) % cycle.length]);
  }

  return (
    <button
      type="button"
      onClick={nextTheme}
      aria-label={labels[theme]}
      title={labels[theme]}
      className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-stone-700 transition-colors hover:bg-black/5 dark:text-stone-200 dark:hover:bg-white/10"
    >
      <span className="relative h-5 w-5">
        <SunIcon
          className={[
            "absolute inset-0 h-5 w-5 transition-all duration-300 ease-out",
            theme === "light"
              ? "rotate-0 scale-100 opacity-100"
              : "-rotate-90 scale-50 opacity-0",
          ].join(" ")}
        />
        <MoonIcon
          className={[
            "absolute inset-0 h-5 w-5 transition-all duration-300 ease-out",
            theme === "dark"
              ? "rotate-0 scale-100 opacity-100"
              : "rotate-90 scale-50 opacity-0",
          ].join(" ")}
        />
        <SystemIcon
          className={[
            "absolute inset-0 h-5 w-5 transition-all duration-300 ease-out",
            theme === "system"
              ? "rotate-0 scale-100 opacity-100"
              : "scale-50 opacity-0",
          ].join(" ")}
        />
      </span>
    </button>
  );
}
