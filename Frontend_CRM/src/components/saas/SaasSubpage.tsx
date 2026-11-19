import Link from "next/link";
import { copy } from "@/lib/i18n";
import { getServerLocale } from "@/lib/i18n/server";

type SaasSubpageProps = {
  title: string;
  lead?: string;
  children: React.ReactNode;
};

export async function SaasSubpage({ title, lead, children }: SaasSubpageProps) {
  const locale = await getServerLocale();
  const t = copy(locale, {
    pl: { home: "← Strona główna" },
    en: { home: "← Home" },
  });

  return (
    <article className="py-14 sm:py-20">
      <h1 className="max-w-2xl font-[family-name:var(--font-saas-display)] text-3xl font-semibold tracking-tight text-stone-900 sm:text-4xl dark:text-stone-50">
        {title}
      </h1>
      {lead ? (
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-stone-500 dark:text-stone-400">
          {lead}
        </p>
      ) : null}
      <div className="mt-10 max-w-3xl space-y-5 text-base leading-relaxed text-stone-600 dark:text-stone-400">
        {children}
      </div>
      <p className="mt-12">
        <Link
          href="/"
          className="text-sm text-stone-500 transition hover:text-[#1e3a5f] dark:hover:text-[#9ec5e8]"
        >
          {t.home}
        </Link>
      </p>
    </article>
  );
}
