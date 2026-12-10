import Link from "next/link";
import { translate } from "@/lib/i18n";
import { getServerLocale } from "@/lib/i18n/server";

/** Nieznana subdomena albo brak biura */
export default async function PublicNotFound() {
  const locale = await getServerLocale();
  const t = (key: string) => translate(locale, key);
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-lg flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-sm font-medium uppercase tracking-wider text-foreground/45">
        404
      </p>
      <h1 className="mt-3 font-heading text-3xl font-semibold text-primary">
        {t("public.notFound.title")}
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-foreground/60">
        {t("public.notFound.text")}
      </p>
      <Link
        href="/"
        className="mt-8 rounded-agency bg-primary px-5 py-3 text-sm font-medium text-background transition hover:bg-secondary"
      >
        {t("public.notFound.home")}
      </Link>
    </div>
  );
}
