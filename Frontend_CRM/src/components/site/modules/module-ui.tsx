/**
 * Wspólne elementy modułów strony publicznej: kolory zależne od tła, ramka modułu,
 * siatka ofert i osłona widżetów w edytorze.
 */
import {
  PropertyCard,
  type PropertyCardVariant,
} from "@/components/site/offers/PropertyCard";
import type { PropertyListItem } from "@/types";
import type {
  ModuleBackground,
  ModuleSize,
  ModuleStyle,
} from "@/lib/site/layout";

export const BACKGROUND_CLASS: Record<ModuleBackground, string> = {
  none: "",
  soft: "bg-primary/[0.04]",
  primary:
    "bg-gradient-to-br from-primary via-primary to-secondary text-background",
  dark: "bg-secondary text-background",
  accent: "bg-accent text-primary",
};

export const PADDING_CLASS: Record<
  NonNullable<ModuleStyle["padding"]>,
  string
> = {
  none: "",
  sm: "px-5 py-6 sm:px-8",
  md: "px-6 py-10 sm:px-10",
  lg: "px-6 py-14 sm:px-12 sm:py-20",
};

/** Skala nagłówka sekcji dla rozmiaru modułu. */
export const HEADING_SIZE: Record<ModuleSize, string> = {
  small: "text-lg",
  medium: "text-2xl",
  large: "text-3xl sm:text-4xl",
};

/** Kolory tekstu/przycisków zależne od tła (jasne / ciemne / akcent). */
export type Tone = {
  dark: boolean;
  heading: string;
  muted: string;
  eyebrow: string;
  button: string;
  ghost: string;
  link: string;
};

export function toneFor(bg: ModuleBackground): Tone {
  if (bg === "primary" || bg === "dark") {
    return {
      dark: true,
      heading: "text-background",
      muted: "text-background/75",
      eyebrow: "text-accent",
      button: "bg-accent text-primary hover:brightness-105",
      ghost:
        "border border-background/25 text-background hover:bg-background/10",
      link: "text-accent",
    };
  }
  if (bg === "accent") {
    return {
      dark: false,
      heading: "text-primary",
      muted: "text-primary/75",
      eyebrow: "text-primary/70",
      button: "bg-primary text-background hover:bg-secondary",
      ghost: "border border-primary/25 text-primary hover:bg-primary/5",
      link: "text-primary",
    };
  }
  return {
    dark: false,
    heading: "text-primary",
    muted: "text-foreground/60",
    eyebrow: "text-secondary",
    button: "bg-primary text-background hover:bg-secondary",
    ghost: "border border-primary/20 text-primary hover:bg-primary/5",
    link: "text-primary",
  };
}

export function ModuleFrame({
  style,
  className = "",
  children,
}: {
  style: Required<ModuleStyle>;
  className?: string;
  children: React.ReactNode;
}) {
  const full = style.width === "full";
  const outer = [
    "relative overflow-hidden",
    BACKGROUND_CLASS[style.background],
    PADDING_CLASS[style.padding],
    style.align === "center" ? "text-center" : "",
    // Pełna szerokość: wyjście poza kontener strony (max-w-6xl).
    full ? "left-1/2 w-screen max-w-[100vw] -translate-x-1/2" : "",
    !full && style.rounded ? "rounded-agency" : "",
    style.border ? "border border-primary/10" : "",
  ].join(" ");

  const inner = [
    full ? "mx-auto max-w-6xl px-4 sm:px-6" : "",
    style.width === "narrow" ? "max-w-2xl" : "",
    style.width === "narrow" && style.align === "center" ? "mx-auto" : "",
    className,
  ].join(" ");

  return (
    <section className={outer}>
      <div className={inner}>{children}</div>
    </section>
  );
}

/** Siatka ofert — układ zależy od rozmiaru (lista / karty / duże karty). */
export function PropertyGrid({
  items,
  size,
  columns,
}: {
  items: PropertyListItem[];
  size: ModuleSize;
  columns: number;
}) {
  const variant: PropertyCardVariant =
    size === "small" ? "compact" : size === "large" ? "large" : "card";
  const grid =
    size === "small"
      ? "gap-3 sm:grid-cols-2"
      : size === "large"
        ? "gap-6 md:grid-cols-2"
        : columns === 2
          ? "gap-4 sm:grid-cols-2"
          : columns === 4
            ? "gap-4 sm:grid-cols-2 lg:grid-cols-4"
            : "gap-4 sm:grid-cols-2 lg:grid-cols-3";
  return (
    <div className={`grid text-left ${grid}`}>
      {items.map((item) => (
        <PropertyCard key={item.id} item={item} variant={variant} />
      ))}
    </div>
  );
}

/** W edytorze widżety interaktywne (mapa, formularz) tylko się wyświetla. */
export function Inert({
  editing,
  children,
}: {
  editing: boolean;
  children: React.ReactNode;
}) {
  if (!editing) return <>{children}</>;
  return (
    <div className="pointer-events-none select-none" aria-hidden>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
