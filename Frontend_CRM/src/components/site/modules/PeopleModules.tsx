/** Moduły strony publicznej: team, contact */
import { Mail, Phone } from "lucide-react";
import { EditableText } from "@/components/site/editor/EditableText";
import { TeamGrid } from "@/components/site/layout/TeamGrid";
import { translate } from "@/lib/i18n";
import type { ModuleCtx } from "./module-ctx";
import { ModuleFrame } from "./module-ui";

export function TeamModule(ctx: ModuleCtx<"team">) {
  const { module, team, locale, tx, style, size, tone, heading, id, show } =
    ctx;
  const p = module.props;
  const pl = locale === "pl";
  return (
    <ModuleFrame style={style}>
      <EditableText
        moduleId={id}
        field="title"
        value={tx(p.title)}
        as="h2"
        className={`block font-heading font-semibold ${heading} ${tone.heading}`}
      />
      {show(p.subtitle) ? (
        <EditableText
          moduleId={id}
          field="subtitle"
          value={tx(p.subtitle)}
          as="p"
          className={`mt-2 block text-base ${tone.muted}`}
        />
      ) : null}
      <div className="mt-8">
        <TeamGrid
          team={team}
          size={size}
          pl={pl}
          showContacts={p.showContacts !== false}
          emptyText={pl ? "Brak osób do wyświetlenia." : "Nobody to show yet."}
        />
      </div>
    </ModuleFrame>
  );
}

export function ContactModule(ctx: ModuleCtx<"contact">) {
  const {
    module,
    agency,
    editing,
    locale,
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
  const hasEmail = p.showEmail !== false && !!agency.email;
  const hasPhone = p.showPhone !== false && !!agency.phone;
  const missing =
    editing && !hasEmail && !hasPhone ? (
      <p className={`text-sm ${tone.muted}`}>
        Uzupełnij e-mail lub telefon w Ustawieniach biura.
      </p>
    ) : null;

  // mały: jedna linia
  if (size === "small") {
    return (
      <ModuleFrame
        style={style}
        className={`flex flex-wrap items-center gap-x-6 gap-y-2 text-sm ${rowAlign}`}
      >
        <EditableText
          moduleId={id}
          field="title"
          value={tx(p.title)}
          as="h2"
          className={`font-heading text-base font-semibold ${tone.heading}`}
        />
        {hasEmail ? (
          <a
            href={`mailto:${agency.email}`}
            className={`inline-flex items-center gap-1.5 font-medium hover:underline ${tone.link}`}
          >
            <Mail size={14} strokeWidth={1.75} aria-hidden />
            {agency.email}
          </a>
        ) : null}
        {hasPhone ? (
          <a
            href={`tel:${agency.phone}`}
            className={`inline-flex items-center gap-1.5 font-medium hover:underline ${tone.link}`}
          >
            <Phone size={14} strokeWidth={1.75} aria-hidden />
            {agency.phone}
          </a>
        ) : null}
        {missing}
      </ModuleFrame>
    );
  }

  // duży: kafelki e-mail i telefon
  if (size === "large") {
    const tile = `flex items-center gap-4 rounded-agency border p-6 text-left transition ${tone.dark ? "border-background/20 hover:bg-background/10" : "border-primary/10 bg-background hover:border-accent/50 hover:shadow-md"}`;
    return (
      <ModuleFrame style={style}>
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
            className={`mt-2 block text-base ${tone.muted}`}
          />
        ) : null}
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {hasEmail ? (
            <a href={`mailto:${agency.email}`} className={tile}>
              <span
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${tone.dark ? "bg-background/10" : "bg-accent/20"}`}
              >
                <Mail
                  size={22}
                  strokeWidth={1.5}
                  aria-hidden
                  className={tone.link}
                />
              </span>
              <span>
                <span className={`block text-sm ${tone.muted}`}>{translate(locale, "public.lead.email")}</span>
                <span className={`block text-lg font-semibold ${tone.heading}`}>
                  {agency.email}
                </span>
              </span>
            </a>
          ) : null}
          {hasPhone ? (
            <a href={`tel:${agency.phone}`} className={tile}>
              <span
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${tone.dark ? "bg-background/10" : "bg-accent/20"}`}
              >
                <Phone
                  size={22}
                  strokeWidth={1.5}
                  aria-hidden
                  className={tone.link}
                />
              </span>
              <span>
                <span className={`block text-sm ${tone.muted}`}>{translate(locale, "public.lead.phone")}</span>
                <span className={`block text-lg font-semibold ${tone.heading}`}>
                  {agency.phone}
                </span>
              </span>
            </a>
          ) : null}
        </div>
        {missing}
      </ModuleFrame>
    );
  }

  return (
    <ModuleFrame style={style}>
      <EditableText
        moduleId={id}
        field="title"
        value={tx(p.title)}
        as="h2"
        className={`block font-heading text-2xl font-semibold ${tone.heading}`}
      />
      {show(p.body) ? (
        <EditableText
          moduleId={id}
          field="body"
          value={tx(p.body)}
          multiline
          as="p"
          className={`mt-2 block text-sm ${tone.muted}`}
        />
      ) : null}
      <dl
        className={`mt-5 flex flex-wrap gap-x-10 gap-y-3 text-sm ${rowAlign}`}
      >
        {hasEmail ? (
          <div>
            <dt className={tone.muted}>{translate(locale, "public.lead.email")}</dt>
            <dd>
              <a
                href={`mailto:${agency.email}`}
                className={`font-medium hover:underline ${tone.link}`}
              >
                {agency.email}
              </a>
            </dd>
          </div>
        ) : null}
        {hasPhone ? (
          <div>
            <dt className={tone.muted}>{translate(locale, "public.lead.phone")}</dt>
            <dd>
              <a
                href={`tel:${agency.phone}`}
                className={`font-medium hover:underline ${tone.link}`}
              >
                {agency.phone}
              </a>
            </dd>
          </div>
        ) : null}
        {missing}
      </dl>
    </ModuleFrame>
  );
}
