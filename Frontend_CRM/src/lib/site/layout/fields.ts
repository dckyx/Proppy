/**
 * Opis pól treści modułów (formularz w inspektorze edytora).
 */

import { SiteModuleType } from "./model";


export type FieldKind =
  "text" | "textarea" | "url" | "number" | "checkbox" | "select";

export type ModuleField = {
  key: string;
  label: string;
  kind: FieldKind;
  /** Pole tekstowe z wersją PL i EN w edytorze. */
  localized?: boolean;
  min?: number;
  max?: number;
  options?: { value: string; label: string }[];
};

export const MODULE_FIELDS: Record<SiteModuleType, ModuleField[]> = {
  hero: [
    {
      key: "eyebrow",
      label: "Nadtytuł (puste = nazwa biura)",
      kind: "text",
      localized: true,
    },
    { key: "headline", label: "Nagłówek", kind: "text", localized: true },
    { key: "subline", label: "Podtytuł", kind: "textarea", localized: true },
    {
      key: "ctaPrimaryLabel",
      label: "Przycisk główny (tekst)",
      kind: "text",
      localized: true,
    },
    { key: "ctaPrimaryHref", label: "Przycisk główny (link)", kind: "url" },
    {
      key: "ctaSecondaryLabel",
      label: "Przycisk drugi (tekst)",
      kind: "text",
      localized: true,
    },
    { key: "ctaSecondaryHref", label: "Przycisk drugi (link)", kind: "url" },
  ],
  featured: [
    { key: "title", label: "Tytuł", kind: "text", localized: true },
    { key: "subtitle", label: "Podtytuł", kind: "text", localized: true },
    { key: "limit", label: "Liczba ofert", kind: "number", min: 1, max: 12 },
    {
      key: "columns",
      label: "Kolumny",
      kind: "select",
      options: [
        { value: "2", label: "2 kolumny" },
        { value: "3", label: "3 kolumny" },
        { value: "4", label: "4 kolumny" },
      ],
    },
  ],
  text: [
    { key: "title", label: "Tytuł", kind: "text", localized: true },
    { key: "body", label: "Treść", kind: "textarea", localized: true },
  ],
  image: [
    { key: "imageUrl", label: "Adres zdjęcia (URL)", kind: "url" },
    { key: "title", label: "Tytuł", kind: "text", localized: true },
    { key: "body", label: "Opis", kind: "textarea", localized: true },
    {
      key: "imagePosition",
      label: "Położenie zdjęcia",
      kind: "select",
      options: [
        { value: "left", label: "Po lewej" },
        { value: "right", label: "Po prawej" },
      ],
    },
    {
      key: "buttonLabel",
      label: "Przycisk (tekst)",
      kind: "text",
      localized: true,
    },
    { key: "buttonHref", label: "Przycisk (link)", kind: "url" },
  ],
  stats: [
    {
      key: "title",
      label: "Tytuł (opcjonalnie)",
      kind: "text",
      localized: true,
    },
  ],
  cta: [
    { key: "title", label: "Tytuł", kind: "text", localized: true },
    { key: "body", label: "Opis", kind: "textarea", localized: true },
    {
      key: "buttonLabel",
      label: "Przycisk (tekst)",
      kind: "text",
      localized: true,
    },
    { key: "buttonHref", label: "Przycisk (link)", kind: "url" },
  ],
  contact: [
    { key: "title", label: "Tytuł", kind: "text", localized: true },
    { key: "body", label: "Opis", kind: "textarea", localized: true },
    { key: "showEmail", label: "Pokaż e-mail biura", kind: "checkbox" },
    { key: "showPhone", label: "Pokaż telefon biura", kind: "checkbox" },
  ],
  team: [
    { key: "title", label: "Tytuł", kind: "text", localized: true },
    { key: "subtitle", label: "Podtytuł", kind: "text", localized: true },
    { key: "showContacts", label: "Pokaż telefon i e-mail", kind: "checkbox" },
  ],
  listings: [
    { key: "title", label: "Tytuł", kind: "text", localized: true },
    { key: "showCount", label: "Pokaż liczbę wyników", kind: "checkbox" },
    {
      key: "columns",
      label: "Kolumny (rozmiar średni)",
      kind: "select",
      options: [
        { value: "2", label: "2 kolumny" },
        { value: "3", label: "3 kolumny" },
        { value: "4", label: "4 kolumny" },
      ],
    },
    {
      key: "limit",
      label: "Maks. liczba ofert",
      kind: "number",
      min: 1,
      max: 60,
    },
    {
      key: "emptyText",
      label: "Tekst przy braku wyników",
      kind: "textarea",
      localized: true,
    },
  ],
  filters: [
    { key: "title", label: "Tytuł", kind: "text", localized: true },
    { key: "description", label: "Opis", kind: "textarea", localized: true },
  ],
  map: [
    { key: "openByDefault", label: "Mapa otwarta od razu", kind: "checkbox" },
  ],
};
