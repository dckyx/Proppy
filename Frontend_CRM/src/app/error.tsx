"use client";

import { useEffect } from "react";
import { copy, useLocale } from "@/lib/i18n";

type ErrorPageProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

/** Segment error.tsx — awaria routera App. */
export default function AppError({ error, reset }: ErrorPageProps) {
  const { locale } = useLocale();
  const t = copy(locale, {
    pl: {
      title: "Wystąpił błąd",
      fallback: "Nie udało się wyświetlić tej strony.",
      retry: "Spróbuj ponownie",
    },
    en: {
      title: "Something went wrong",
      fallback: "This page could not be displayed.",
      retry: "Try again",
    },
  });

  useEffect(() => {
    console.error("[app/error]", error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[50vh] max-w-lg flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <h1 className="font-heading text-2xl font-semibold text-primary">
        {t.title}
      </h1>
      <p className="text-sm text-foreground/60" role="alert">
        {error.message || t.fallback}
      </p>
      <button
        type="button"
        onClick={reset}
        className="rounded-agency bg-primary px-4 py-2 text-sm font-medium text-background"
      >
        {t.retry}
      </button>
    </div>
  );
}
