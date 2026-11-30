import type { ImgHTMLAttributes } from "react";

type PhotoProps = ImgHTMLAttributes<HTMLImageElement> & {
  priority?: boolean;
};

/** Zdjęcie z ustawieniami, które przyspieszają ładowanie */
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
