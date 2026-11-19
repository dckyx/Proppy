/**
 * Walidacja i czyszczenie HTML opisu oferty (biała lista znaczników).
 * Działa zarówno po stronie serwera (Next SSR), jak i w przeglądarce.
 */

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "strike",
  "h1",
  "h2",
  "h3",
  "ul",
  "ol",
  "li",
  "blockquote",
  "a",
  "hr",
  "span",
  "div",
]);

const VOID_TAGS = new Set(["br", "hr"]);

const ALLOWED_ALIGN = new Set(["left", "center", "right", "justify"]);

export function looksLikeHtml(value: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

function escapeText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function plainTextToHtml(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  return trimmed
    .split(/\n{2,}/)
    .map((block) => `<p>${escapeText(block).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function sanitizeAttributes(tag: string, rawAttrs: string): string {
  const parts: string[] = [];

  const alignMatch =
    rawAttrs.match(/text-align\s*:\s*(left|center|right|justify)/i) ??
    rawAttrs.match(/\balign\s*=\s*["']?(left|center|right|justify)["']?/i);
  if (alignMatch) {
    const align = alignMatch[1].toLowerCase();
    if (ALLOWED_ALIGN.has(align)) {
      parts.push(`style="text-align: ${align}"`);
    }
  }

  if (tag === "a") {
    const hrefMatch = rawAttrs.match(
      /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i,
    );
    const rawHref = (
      hrefMatch?.[1] ??
      hrefMatch?.[2] ??
      hrefMatch?.[3] ??
      ""
    ).trim();
    if (/^(https?:\/\/|mailto:|tel:)/i.test(rawHref)) {
      parts.push(`href="${escapeText(rawHref)}"`);
      parts.push('target="_blank"');
      parts.push('rel="noopener noreferrer nofollow"');
    }
  }

  return parts.length > 0 ? ` ${parts.join(" ")}` : "";
}

function sanitizePropertyHtml(html: string): string {
  if (!html?.trim()) return "";

  const withoutDangerousBlocks = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(
      /<(script|style|iframe|object|embed|form|svg|math)\b[^>]*>[\s\S]*?<\/\1>/gi,
      "",
    )
    .replace(
      /<(script|style|iframe|object|embed|form|svg|math)\b[^>]*\/?>/gi,
      "",
    );

  return withoutDangerousBlocks
    .replace(/<\/?([a-zA-Z0-9]+)\b([^>]*)>/g, (_full, rawTag, rawAttrs) => {
      const isClosing = _full.startsWith("</");
      const tag = String(rawTag).toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) return "";

      const normalizedTag = tag === "div" ? "p" : tag;
      if (isClosing) {
        return VOID_TAGS.has(normalizedTag) ? "" : `</${normalizedTag}>`;
      }
      const attrs = sanitizeAttributes(normalizedTag, String(rawAttrs ?? ""));
      return `<${normalizedTag}${attrs}>`;
    })
    .trim();
}

export function descriptionToEditorHtml(raw: string): string {
  if (!raw?.trim()) return "";
  if (looksLikeHtml(raw)) return sanitizePropertyHtml(raw);
  return plainTextToHtml(raw);
}

export function normalizeDescriptionHtml(html: string): string {
  const clean = sanitizePropertyHtml(html);
  const textOnly = clean
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .trim();
  return textOnly ? clean : "";
}
