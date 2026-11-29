/**
 * Moduły strony publicznej: text, image, stats, cta.
 */
import Link from "next/link";
import { ImageIcon } from "lucide-react";
import { EditableText } from "@/components/site/editor/EditableText";
import type { ModuleCtx } from "./module-ctx";
import { ModuleFrame } from "./module-ui";

export function TextModule(ctx: ModuleCtx<"text">) {
  const { module, tx, style, size, tone, heading, id } = ctx;
  const p = module.props;
  const body =
    size === "small"
      ? "text-sm"
      : size === "large"
        ? "text-lg sm:text-xl"
        : "text-base";
  return (
    <ModuleFrame style={style}>
      <div className={size === "large" ? "space-y-5" : "space-y-3"}>
        <EditableText
          moduleId={id}
          field="title"
          value={tx(p.title)}
          as="h2"
          className={`block font-heading font-semibold ${heading} ${tone.heading}`}
        />
        <EditableText
          moduleId={id}
          field="body"
          value={tx(p.body)}
          multiline
          as="p"
          className={`block whitespace-pre-wrap leading-relaxed ${body} ${tone.muted}`}
        />
      </div>
    </ModuleFrame>
  );
}

export function ImageModule(ctx: ModuleCtx<"image">) {
  const {
    module,
    editing,
    tx,
    style,
    size,
    tone,
    rowAlign,
    heading,
    id,
    show,
  } = ctx;
  const p = module.props;
  const right = p.imagePosition === "right";
  // Mały: miniatura; średni: pół na pół; duży: szerokie zdjęcie nad tekstem.
  const grid =
    size === "small"
      ? right
        ? "md:grid-cols-[1fr_12rem]"
        : "md:grid-cols-[12rem_1fr]"
      : size === "large"
        ? ""
        : "md:grid-cols-2";
  const aspect =
    size === "small"
      ? "aspect-square"
      : size === "large"
        ? "aspect-[21/9]"
        : "aspect-[4/3]";
  return (
    <ModuleFrame style={style}>
      <div
        className={`grid items-center ${size === "small" ? "gap-5" : "gap-8"} ${grid}`}
      >
        <div className={right && size !== "large" ? "md:order-last" : ""}>
          {p.imageUrl ? (
            // Zwykłe <img> — adres podaje użytkownik, dowolna domena.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={p.imageUrl}
              alt={tx(p.title) || ""}
              className={`w-full rounded-agency object-cover ${aspect}`}
            />
          ) : (
            <div
              className={`flex w-full flex-col items-center justify-center gap-2 rounded-agency bg-gradient-to-br from-primary/15 to-accent/25 text-sm opacity-80 ${aspect}`}
            >
              <ImageIcon size={28} strokeWidth={1.5} aria-hidden />
              {editing && size !== "small" ? (
                <span>Wklej adres zdjęcia w panelu „Treść”</span>
              ) : null}
            </div>
          )}
        </div>
        <div
          className={
            size === "large" ? "mx-auto max-w-3xl space-y-4" : "space-y-3"
          }
        >
          <EditableText
            moduleId={id}
            field="title"
            value={tx(p.title)}
            as="h2"
            className={`block font-heading font-semibold ${heading} ${tone.heading}`}
          />
          {show(p.body) ? (
            <EditableText
              moduleId={id}
              field="body"
              value={tx(p.body)}
              multiline
              as="p"
              className={`block leading-relaxed ${size === "small" ? "text-sm" : size === "large" ? "text-lg" : "text-base"} ${tone.muted}`}
            />
          ) : null}
          {tx(p.buttonLabel) ? (
            <div className={`flex pt-2 ${rowAlign}`}>
              <Link
                href={p.buttonHref || "/kontakt"}
                className={`inline-flex rounded-agency px-5 py-3 text-sm font-medium transition ${tone.button}`}
              >
                <EditableText
                  moduleId={id}
                  field="buttonLabel"
                  value={tx(p.buttonLabel)}
                />
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </ModuleFrame>
  );
}

export function StatsModule(ctx: ModuleCtx<"stats">) {
  const { module, tx, style, size, tone, rowAlign, heading, id, show } = ctx;
  const p = module.props;
  const items = Array.isArray(p.items) ? p.items : [];

  // Mały: jeden pasek „liczba + opis” obok siebie.
  if (size === "small") {
    return (
      <ModuleFrame style={style}>
        {show(p.title) ? (
          <EditableText
            moduleId={id}
            field="title"
            value={tx(p.title)}
            placeholder="Tytuł sekcji (opcjonalnie)"
            as="h2"
            className={`mb-3 block font-heading text-base font-semibold ${tone.heading}`}
          />
        ) : null}
        <dl
          className={`flex flex-wrap items-baseline gap-x-8 gap-y-2 ${rowAlign}`}
        >
          {items.map((item, i) => (
            <div key={i} className="flex items-baseline gap-2">
              <EditableText
                moduleId={id}
                field={`items.${i}.value`}
                value={tx(item.value)}
                as="dt"
                className={`font-heading text-xl font-semibold ${tone.heading}`}
              />
              <EditableText
                moduleId={id}
                field={`items.${i}.label`}
                value={tx(item.label)}
                as="dd"
                className={`text-sm ${tone.muted}`}
              />
            </div>
          ))}
        </dl>
      </ModuleFrame>
    );
  }

  const large = size === "large";
  const cols =
    items.length >= 4
      ? "lg:grid-cols-4"
      : items.length === 3
        ? "sm:grid-cols-3"
        : "sm:grid-cols-2";
  return (
    <ModuleFrame style={style}>
      {show(p.title) ? (
        <EditableText
          moduleId={id}
          field="title"
          value={tx(p.title)}
          placeholder="Tytuł sekcji (opcjonalnie)"
          as="h2"
          className={`mb-8 block font-heading font-semibold ${heading} ${tone.heading}`}
        />
      ) : null}
      <dl className={`grid grid-cols-2 ${large ? "gap-10" : "gap-6"} ${cols}`}>
        {items.map((item, i) => (
          <div key={i} className="space-y-1">
            <EditableText
              moduleId={id}
              field={`items.${i}.value`}
              value={tx(item.value)}
              as="dt"
              className={`block font-heading font-semibold ${large ? "text-5xl sm:text-6xl" : "text-3xl sm:text-4xl"} ${tone.heading}`}
            />
            <EditableText
              moduleId={id}
              field={`items.${i}.label`}
              value={tx(item.label)}
              as="dd"
              className={`block ${large ? "text-base" : "text-sm"} ${tone.muted}`}
            />
          </div>
        ))}
      </dl>
    </ModuleFrame>
  );
}

export function CtaModule(ctx: ModuleCtx<"cta">) {
  const {
    module,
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
  const button = tx(p.buttonLabel) ? (
    <Link
      href={p.buttonHref || "/kontakt"}
      className={`inline-flex shrink-0 rounded-agency font-medium transition ${size === "large" ? "px-7 py-4 text-base" : "px-5 py-3 text-sm"} ${tone.button}`}
    >
      <EditableText
        moduleId={id}
        field="buttonLabel"
        value={tx(p.buttonLabel)}
      />
    </Link>
  ) : null;

  // Mały: pasek — tekst po lewej, przycisk po prawej.
  if (size === "small") {
    return (
      <ModuleFrame
        style={style}
        className={`flex flex-col gap-4 ${center ? "items-center" : "sm:flex-row sm:items-center sm:justify-between"}`}
      >
        <div className="min-w-0">
          <EditableText
            moduleId={id}
            field="title"
            value={tx(p.title)}
            as="h2"
            className={`block font-heading text-lg font-semibold ${tone.heading}`}
          />
          {show(p.body) ? (
            <EditableText
              moduleId={id}
              field="body"
              value={tx(p.body)}
              as="p"
              className={`mt-0.5 block text-sm ${tone.muted}`}
            />
          ) : null}
        </div>
        {button}
      </ModuleFrame>
    );
  }

  // Duży: wyśrodkowany baner niezależnie od wyrównania.
  const large = size === "large";
  return (
    <ModuleFrame
      style={style}
      className={large ? "py-6 text-center sm:py-10" : ""}
    >
      <EditableText
        moduleId={id}
        field="title"
        value={tx(p.title)}
        as="h2"
        className={`block font-heading font-semibold ${large ? "mx-auto max-w-3xl text-3xl sm:text-5xl" : "text-2xl"} ${tone.heading}`}
      />
      {show(p.body) ? (
        <EditableText
          moduleId={id}
          field="body"
          value={tx(p.body)}
          multiline
          as="p"
          className={`mt-3 block ${large ? "mx-auto max-w-2xl text-lg" : `max-w-xl text-sm ${blockAlign}`} ${tone.muted}`}
        />
      ) : null}
      {button ? (
        <div className={`mt-6 flex ${large ? "justify-center" : rowAlign}`}>
          {button}
        </div>
      ) : null}
    </ModuleFrame>
  );
}
