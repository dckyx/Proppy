"use client";

const companies = [
  "Janusz-Pol Nieruchomości",
  "Hobby Housing",
  "Skibestate",
  "Dom & Klucz",
  "Miasto M2",
  "Nord Estate",
  "Atelier Lokum",
  "Brick & Roof",
  "Portal Domów",
  "Agencja Centrum",
];

export function CompanyMarquee() {
  const row = [...companies, ...companies];

  return (
    <div className="overflow-hidden border-y border-[#1e3a5f]/10 bg-white/70 dark:border-stone-800 dark:bg-stone-900/50">
      <div className="flex w-max animate-marquee-ltr">
        {row.map((name, i) => (
          <span
            key={`${name}-${i}`}
            className="whitespace-nowrap px-8 py-5 text-sm text-[#1e3a5f]/55 dark:text-stone-500"
          >
            TEEEEST
          </span>
        ))}
      </div>
    </div>
  );
}
