import Link from "next/link";

/** Nieznana subdomena lub brak biura. */
export default function PublicNotFound() {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-lg flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-sm font-medium uppercase tracking-wider text-foreground/45">
        404
      </p>
      <h1 className="mt-3 font-heading text-3xl font-semibold text-primary">
        Nie znaleziono
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-foreground/60">
        Ta strona biura nie istnieje, oferta jest niedostępna albo subdomena nie
        jest przypisana do agencji.
      </p>
      <Link
        href="/"
        className="mt-8 rounded-agency bg-primary px-5 py-3 text-sm font-medium text-background transition hover:bg-secondary"
      >
        Strona główna
      </Link>
    </div>
  );
}
