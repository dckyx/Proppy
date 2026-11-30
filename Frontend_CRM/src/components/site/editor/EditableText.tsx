/** Tekst edytowalny bezpośrednio na stronie (tryb edytora) */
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
  onCommit: (
    moduleId: string,
    field: string,
    value: string,
    locale: Locale,
  ) => void;
  contentLocale: Locale;
};

export const EditableTextContext =
  createContext<EditableTextContextValue | null>(null);

type EditableTextProps = {
  moduleId: string;
  field: string;
  value: string | undefined;
  as?: ElementType;
  className?: string;
  multiline?: boolean;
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
