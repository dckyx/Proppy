/**
 * Logo Proppy w wariancie pasującym do motywu: jasny motyw dostaje wersję granatową,
 * ciemny wersję jasnoniebieską (pliki w public/brand). `variant="mark"` to sama ikona „P”.
 */
/* eslint-disable @next/next/no-img-element */

type Props = {
  variant?: "full" | "mark";
  /** Klasy wysokości/szerokości, np. "h-7". */
  className?: string;
  /** Wymuś wariant niezależnie od motywu (np. na zawsze ciemnym tle). */
  force?: "light" | "dark";
  alt?: string;
};

export function ProppyLogo({
  variant = "full",
  className = "h-7",
  force,
  alt = "Proppy",
}: Props) {
  const file = (tone: "light" | "dark") =>
    `/brand/proppy-${variant === "mark" ? "mark" : "logo"}-${tone}.svg`;

  if (force) {
    return (
      <img src={file(force)} alt={alt} className={`w-auto ${className}`} />
    );
  }
  return (
    <>
      <img
        src={file("light")}
        alt={alt}
        className={`w-auto dark:hidden ${className}`}
      />
      <img
        src={file("dark")}
        alt=""
        aria-hidden
        className={`hidden w-auto dark:block ${className}`}
      />
    </>
  );
}
