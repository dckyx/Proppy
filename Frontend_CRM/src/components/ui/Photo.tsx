import type { ImgHTMLAttributes } from "react";

type PhotoProps = ImgHTMLAttributes<HTMLImageElement> & {
  /** Zdjęcie widoczne od razu po wejściu na stronę (np. pierwsze w galerii). */
  priority?: boolean;
};

/**
 * Zdjęcie z ustawieniami przyspieszającymi ładowanie:
 *  - `loading="lazy"` — zdjęcia poza ekranem pobierają się dopiero przy przewijaniu,
 *  - `decoding="async"` — dekodowanie nie blokuje reszty strony,
 *  - `priority` — pierwsze zdjęcie ładuje się od razu i z wysokim priorytetem.
 * Adresy zdjęć są dowolne (S3 z podpisem), więc nie używamy `next/image`.
 */
export function Photo({ priority = false, alt = "", ...rest }: PhotoProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      {...rest}
    />
  );
}
