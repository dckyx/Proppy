/** Pasek informujący, że biuro jest wersją demo z danymi testowymi */
import { translate, DEFAULT_LOCALE, type Locale } from "@/lib/i18n";

export function DemoBanner({
  show,
  locale = DEFAULT_LOCALE,
}: {
  show?: boolean;
  locale?: Locale;
}) {
  if (!show) return null;
  return (
    <div
      role="status"
      className="w-full bg-amber-400 px-4 py-1.5 text-center text-xs font-medium text-amber-950"
    >
      {translate(locale, "public.demoBanner")}
    </div>
  );
}
