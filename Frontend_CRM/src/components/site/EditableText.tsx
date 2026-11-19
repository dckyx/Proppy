/**
 * Tekst edytowalny bezpośrednio na stronie (tryb edytora).
 *
 * Poza edytorem renderuje zwykły element z tekstem. W podglądzie edytora
 * (gdy jest EditableTextContext) element dostaje contentEditable, a po
 * wyjściu z pola (blur) zgłasza nową wartość do edytora — w wersji
 * językowej wskazanej przez contentLocale (PL lub EN).
 */
"use client";

import {
  createContext,
  useContext,
  type ElementType,
  type KeyboardEvent,
  type ClipboardEvent,
} from "react";
import type { Locale } from "@/lib/i18n";

type EditableTextContextValue = {
  /** Zapis tekstu w konkretnym języku (PL/EN). */
  onCommit: (
    moduleId: string,
    field: string,
    value: string,
    locale: Locale,
  ) => void;
  /** Język treści edytowanej w podglądzie. */
  contentLocale: Locale;
};

export const EditableTextContext =
  createContext<EditableTextContextValue | null>(null);

type EditableTextProps = {
  moduleId: string;
  /** Ścieżka pola w props, np. "headline" albo "items.0.value". */
  field: string;
  value: string | undefined;
  as?: ElementType;
  className?: string;
  multiline?: boolean;
  /** Tekst pokazywany w edytorze, gdy pole jest puste. */
  placeholder?: string;
};

export function EditableText({
  moduleId,
  field,
  value,
  as: Tag = "span",
  className,
  multiline = false,
  placeholder = "Kliknij, aby wpisać tekst…",
}: EditableTextProps) {
  const ctx = useContext(EditableTextContext);
  const text = value ?? "";

  if (!ctx) {
    return <Tag className={className}>{text}</Tag>;
  }

  function onKeyDown(e: KeyboardEvent<HTMLElement>) {
    if ((e.key === "Enter" && !multiline) || e.key === "Escape") {
      e.preventDefault();
      e.currentTarget.blur();
    }
    e.stopPropagation();
  }

  function onPaste(e: ClipboardEvent<HTMLElement>) {
    e.preventDefault();
    const plain = e.clipboardData.getData("text/plain");
    document.execCommand("insertText", false, plain);
  }

  const langHint = ctx.contentLocale === "en" ? "EN" : "PL";

  return (
    <Tag
      key={`${ctx.contentLocale}:${text}`}
      className={[
        className ?? "",
        "cursor-text rounded-sm outline-none focus:ring-2 focus:ring-sky-500/70 focus:ring-offset-2",
        "empty:before:opacity-45 empty:before:content-[attr(data-placeholder)]",
        multiline ? "whitespace-pre-wrap" : "",
      ].join(" ")}
      contentEditable
      suppressContentEditableWarning
      spellCheck
      data-placeholder={`${placeholder} (${langHint})`}
      data-editable-text=""
      data-content-locale={ctx.contentLocale}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      onBlur={(e: React.FocusEvent<HTMLElement>) => {
        const next = (e.currentTarget.innerText ?? "").replace(/\u00a0/g, " ");
        const cleaned = multiline
          ? next.replace(/\n+$/, "")
          : next.replace(/\s*\n\s*/g, " ").trim();
        if (cleaned !== text) {
          ctx.onCommit(moduleId, field, cleaned, ctx.contentLocale);
        }
      }}
    >
      {text}
    </Tag>
  );
}
