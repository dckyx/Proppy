/**
 * Moduły strony publicznej: hero.
 */
import Link from "next/link";
import { EditableText } from "@/components/site/editor/EditableText";
import type { ModuleCtx } from "./module-ctx";
import { ModuleFrame } from "./module-ui";

export function HeroModule(ctx: ModuleCtx<"hero">) {
  const {
    module,
    agency,
    editing,
    tx,
    style,
    size,
    tone,
    center,
    rowAlign,
    blockAlign,
    id,
    show,
  } = ctx;
  const p = module.props;
  const buttonSize =
    size === "large"
      ? "px-7 py-4 text-base"
      : size === "small"
        ? "px-4 py-2 text-sm"
        : "px-5 py-3 text-sm";
  const buttons = (
    <div
      className={`flex flex-wrap gap-3 ${size === "small" ? "" : "mt-8"} ${rowAlign}`}
    >
      {tx(p.ctaPrimaryLabel) ? (
        <Link
          href={p.ctaPrimaryHref || "/oferty"}
          className={`rounded-agency font-semibold transition ${buttonSize} ${tone.button}`}
        >
          <EditableText
            moduleId={id}
            field="ctaPrimaryLabel"
            value={tx(p.ctaPrimaryLabel)}
          />
        </Link>
      ) : null}
      {tx(p.ctaSecondaryLabel) ? (
        <Link
          href={p.ctaSecondaryHref || "/kontakt"}
          className={`rounded-agency font-medium transition ${buttonSize} ${tone.ghost}`}
        >
          <EditableText
            moduleId={id}
            field="ctaSecondaryLabel"
            value={tx(p.ctaSecondaryLabel)}
          />
        </Link>
      ) : null}
    </div>
  );
  const eyebrow = (
    <EditableText
      moduleId={id}
      field="eyebrow"
      value={tx(p.eyebrow).trim() ? tx(p.eyebrow) : editing ? "" : agency.name}
      placeholder={agency.name}
      as="p"
      className={`font-medium uppercase tracking-[0.18em] ${size === "small" ? "text-xs" : "text-sm"} ${tone.eyebrow}`}
    />
  );

  // Mały: niski pasek, tekst po lewej, przyciski po prawej.
  if (size === "small") {
    return (
      <ModuleFrame
        style={style}
        className={`flex flex-col gap-4 ${center ? "items-center" : "sm:flex-row sm:items-center sm:justify-between"}`}
      >
        <div className="min-w-0">
          {eyebrow}
          <EditableText
            moduleId={id}
            field="headline"
            value={tx(p.headline)}
            as="h1"
            className={`mt-1 block font-heading text-xl font-semibold leading-snug sm:text-2xl ${tone.heading}`}
          />
          {show(p.subline) ? (
            <EditableText
              moduleId={id}
              field="subline"
              value={tx(p.subline)}
              as="p"
              className={`mt-1 block text-sm ${tone.muted}`}
            />
          ) : null}
        </div>
        {buttons}
      </ModuleFrame>
    );
  }

  const large = size === "large";
  return (
    <ModuleFrame
      style={style}
      className={
        large
          ? `flex min-h-[24rem] flex-col justify-center sm:min-h-[32rem] ${center ? "items-center" : ""}`
          : ""
      }
    >
      {tone.dark ? (
        <>
          <div
            aria-hidden
            className={`pointer-events-none absolute -right-16 -top-16 rounded-full bg-accent/25 blur-3xl ${large ? "h-96 w-96" : "h-56 w-56"}`}
          />
          <div
            aria-hidden
            className={`pointer-events-none absolute -bottom-24 -left-20 rounded-full bg-background/10 blur-3xl ${large ? "h-80 w-80" : "h-48 w-48"}`}
          />
        </>
      ) : null}
      {eyebrow}
      <EditableText
        moduleId={id}
        field="headline"
        value={tx(p.headline)}
        as="h1"
        className={`mt-4 block font-heading font-semibold leading-tight tracking-tight ${large ? "max-w-4xl text-4xl sm:text-6xl" : "max-w-2xl text-3xl sm:text-5xl"} ${tone.heading} ${blockAlign}`}
      />
      {show(p.subline) ? (
        <EditableText
          moduleId={id}
          field="subline"
          value={tx(p.subline)}
          multiline
          as="p"
          className={`mt-4 block ${large ? "max-w-2xl text-lg sm:text-xl" : "max-w-xl text-base sm:text-lg"} ${tone.muted} ${blockAlign}`}
        />
      ) : null}
      {buttons}
    </ModuleFrame>
  );
}
