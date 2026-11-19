"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type ReactNode,
} from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Type,
  Underline,
  Undo2,
  Unlink,
} from "lucide-react";
import {
  descriptionToEditorHtml,
  normalizeDescriptionHtml,
} from "@/lib/crm/sanitize-html";

type Props = {
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  placeholder?: string;
  maxCharacters?: number;
};

type ActiveFormatState = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  ul: boolean;
  ol: boolean;
  block: string;
};

const emptyFormat: ActiveFormatState = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  ul: false,
  ol: false,
  block: "p",
};

export function PropertyDescriptionEditor({
  value,
  onChange,
  disabled = false,
  placeholder = "Opisz najważniejsze atuty nieruchomości, układ pomieszczeń, okolicę i komunikację…",
  maxCharacters = 12_000,
}: Props) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastEmittedRef = useRef<string>("");
  const [plainText, setPlainText] = useState("");
  const [formats, setFormats] = useState<ActiveFormatState>(emptyFormat);

  const syncStatsAndFormats = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    setPlainText(el.innerText.replace(/\u00a0/g, " ").trim());

    if (typeof document === "undefined") return;
    const selection = document.getSelection();
    if (!selection || !el.contains(selection.anchorNode)) return;

    try {
      const rawBlock = String(document.queryCommandValue("formatBlock") || "p")
        .toLowerCase()
        .replace(/[<>]/g, "");
      setFormats({
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        underline: document.queryCommandState("underline"),
        strike: document.queryCommandState("strikeThrough"),
        ul: document.queryCommandState("insertUnorderedList"),
        ol: document.queryCommandState("insertOrderedList"),
        block: rawBlock || "p",
      });
    } catch {
      /* queryCommand* może rzucić w nietypowym zaznaczeniu */
    }
  }, []);

  // Synchronizacja wartości przychodzącej z API (pierwsze wczytanie / reset po zapisie).
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const nextHtml = descriptionToEditorHtml(value);
    if (nextHtml === lastEmittedRef.current && el.innerHTML !== "") return;
    if (document.activeElement === el && el.innerHTML !== "") return;

    el.innerHTML = nextHtml;
    lastEmittedRef.current = normalizeDescriptionHtml(nextHtml);
    setPlainText(el.innerText.replace(/\u00a0/g, " ").trim());
  }, [value]);

  useEffect(() => {
    function onSelectionChange() {
      syncStatsAndFormats();
    }
    document.addEventListener("selectionchange", onSelectionChange);
    return () =>
      document.removeEventListener("selectionchange", onSelectionChange);
  }, [syncStatsAndFormats]);

  function emitChange() {
    const el = editorRef.current;
    if (!el) return;
    const normalized = normalizeDescriptionHtml(el.innerHTML);
    lastEmittedRef.current = normalized;
    syncStatsAndFormats();
    onChange(normalized);
  }

  function runCommand(command: string, arg?: string) {
    const el = editorRef.current;
    if (!el || disabled) return;
    el.focus();
    document.execCommand(command, false, arg);
    emitChange();
  }

  function toggleBlock(tag: "h2" | "h3" | "blockquote" | "p") {
    const current = formats.block;
    const next = current === tag ? "p" : tag;
    runCommand("formatBlock", `<${next}>`);
  }

  function insertLink() {
    const el = editorRef.current;
    if (!el || disabled) return;
    el.focus();
    const url = window.prompt("Adres URL linku:", "https://");
    if (!url) return;
    const trimmed = url.trim();
    if (!trimmed) return;
    const href = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    runCommand("createLink", href);
  }

  function handlePaste(e: ClipboardEvent<HTMLDivElement>) {
    e.preventDefault();
    const text = e.clipboardData.getData("text/plain");
    document.execCommand("insertText", false, text);
    emitChange();
  }

  const charCount = plainText.length;
  const wordCount = plainText ? plainText.split(/\s+/).length : 0;
  const isEmpty = charCount === 0;

  return (
    <div
      className={[
        "overflow-hidden rounded-md border border-primary/15 bg-background",
        disabled ? "opacity-60" : "",
      ].join(" ")}
    >
      <div
        role="toolbar"
        aria-label="Formatowanie opisu"
        className="flex flex-wrap items-center gap-0.5 border-b border-primary/10 bg-primary/[0.02] px-2 py-1.5"
      >
        <ToolbarButton
          label="Cofnij"
          disabled={disabled}
          onClick={() => runCommand("undo")}
        >
          <Undo2 size={15} strokeWidth={1.75} />
        </ToolbarButton>
        <ToolbarButton
          label="Ponów"
          disabled={disabled}
          onClick={() => runCommand("redo")}
        >
          <Redo2 size={15} strokeWidth={1.75} />
        </ToolbarButton>

        <Divider />

        <ToolbarButton
          label="Pogrubienie (Ctrl+B)"
          active={formats.bold}
          disabled={disabled}
          onClick={() => runCommand("bold")}
        >
          <Bold size={15} strokeWidth={1.75} />
        </ToolbarButton>
        <ToolbarButton
          label="Kursywa (Ctrl+I)"
          active={formats.italic}
          disabled={disabled}
          onClick={() => runCommand("italic")}
        >
          <Italic size={15} strokeWidth={1.75} />
        </ToolbarButton>
        <ToolbarButton
          label="Podkreślenie (Ctrl+U)"
          active={formats.underline}
          disabled={disabled}
          onClick={() => runCommand("underline")}
        >
          <Underline size={15} strokeWidth={1.75} />
        </ToolbarButton>
        <ToolbarButton
          label="Przekreślenie"
          active={formats.strike}
          disabled={disabled}
          onClick={() => runCommand("strikeThrough")}
        >
          <Strikethrough size={15} strokeWidth={1.75} />
        </ToolbarButton>

        <Divider />

        <ToolbarButton
          label="Zwykły akapit"
          active={formats.block === "p" || formats.block === "div"}
          disabled={disabled}
          onClick={() => toggleBlock("p")}
        >
          <Type size={15} strokeWidth={1.75} />
        </ToolbarButton>
        <ToolbarButton
          label="Nagłówek sekcji (H2)"
          active={formats.block === "h2"}
          disabled={disabled}
          onClick={() => toggleBlock("h2")}
        >
          <Heading2 size={15} strokeWidth={1.75} />
        </ToolbarButton>
        <ToolbarButton
          label="Podtytuł (H3)"
          active={formats.block === "h3"}
          disabled={disabled}
          onClick={() => toggleBlock("h3")}
        >
          <Heading3 size={15} strokeWidth={1.75} />
        </ToolbarButton>
        <ToolbarButton
          label="Cytat / wyróżnienie"
          active={formats.block === "blockquote"}
          disabled={disabled}
          onClick={() => toggleBlock("blockquote")}
        >
          <Quote size={15} strokeWidth={1.75} />
        </ToolbarButton>

        <Divider />

        <ToolbarButton
          label="Lista punktowana"
          active={formats.ul}
          disabled={disabled}
          onClick={() => runCommand("insertUnorderedList")}
        >
          <List size={15} strokeWidth={1.75} />
        </ToolbarButton>
        <ToolbarButton
          label="Lista numerowana"
          active={formats.ol}
          disabled={disabled}
          onClick={() => runCommand("insertOrderedList")}
        >
          <ListOrdered size={15} strokeWidth={1.75} />
        </ToolbarButton>

        <Divider />

        <ToolbarButton
          label="Wyrównaj do lewej"
          disabled={disabled}
          onClick={() => runCommand("justifyLeft")}
        >
          <AlignLeft size={15} strokeWidth={1.75} />
        </ToolbarButton>
        <ToolbarButton
          label="Wyśrodkuj"
          disabled={disabled}
          onClick={() => runCommand("justifyCenter")}
        >
          <AlignCenter size={15} strokeWidth={1.75} />
        </ToolbarButton>
        <ToolbarButton
          label="Wyrównaj do prawej"
          disabled={disabled}
          onClick={() => runCommand("justifyRight")}
        >
          <AlignRight size={15} strokeWidth={1.75} />
        </ToolbarButton>
        <ToolbarButton
          label="Wyjustuj"
          disabled={disabled}
          onClick={() => runCommand("justifyFull")}
        >
          <AlignJustify size={15} strokeWidth={1.75} />
        </ToolbarButton>

        <Divider />

        <ToolbarButton
          label="Wstaw link"
          disabled={disabled}
          onClick={insertLink}
        >
          <Link2 size={15} strokeWidth={1.75} />
        </ToolbarButton>
        <ToolbarButton
          label="Usuń link"
          disabled={disabled}
          onClick={() => runCommand("unlink")}
        >
          <Unlink size={15} strokeWidth={1.75} />
        </ToolbarButton>
        <ToolbarButton
          label="Wyczyść formatowanie"
          disabled={disabled}
          onClick={() => runCommand("removeFormat")}
        >
          <RemoveFormatting size={15} strokeWidth={1.75} />
        </ToolbarButton>
      </div>

      <div className="relative">
        {isEmpty ? (
          <p className="pointer-events-none absolute left-4 top-3 text-sm text-foreground/40">
            {placeholder}
          </p>
        ) : null}
        <div
          ref={editorRef}
          role="textbox"
          aria-multiline="true"
          aria-label="Opis nieruchomości"
          contentEditable={!disabled}
          suppressContentEditableWarning
          onInput={emitChange}
          onBlur={emitChange}
          onPaste={handlePaste}
          className="property-desc-html min-h-[240px] max-h-[520px] overflow-y-auto px-4 py-3 text-sm leading-relaxed outline-none"
        />
      </div>

      <div className="flex items-center justify-between border-t border-primary/10 bg-primary/[0.02] px-3 py-1.5 text-[11px] text-foreground/50">
        <span>Obsługiwane skróty: Ctrl+B, Ctrl+I, Ctrl+U, Ctrl+Z</span>
        <span
          className={[
            "tabular-nums",
            charCount > maxCharacters ? "font-semibold text-red-600" : "",
          ].join(" ")}
        >
          {wordCount} słów · {charCount} / {maxCharacters} znaków
        </span>
      </div>
    </div>
  );
}

function ToolbarButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={[
        "inline-flex h-8 w-8 items-center justify-center rounded-md text-foreground/70 transition",
        active
          ? "bg-primary/15 text-primary"
          : "hover:bg-primary/8 hover:text-primary",
        "disabled:pointer-events-none disabled:opacity-35",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span className="mx-1 h-5 w-px bg-primary/10" aria-hidden />;
}
