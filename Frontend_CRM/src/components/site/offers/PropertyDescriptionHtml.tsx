/**
 * Bezpieczne wyświetlenie sformatowanego opisu oferty na stronie publicznej.
 */

import {
  descriptionToEditorHtml,
  looksLikeHtml,
} from "@/lib/crm/sanitize-html";

type Props = {
  description: string;
  emptyLabel?: string;
  className?: string;
};

export function PropertyDescriptionHtml({
  description,
  emptyLabel = "Brak opisu.",
  className = "",
}: Props) {
  const raw = description?.trim() ?? "";
  if (!raw) {
    return (
      <p className={`leading-relaxed text-foreground/70 ${className}`.trim()}>
        {emptyLabel}
      </p>
    );
  }

  // Stare oferty (zwykły tekst) zostawiamy z zachowaniem enterów.
  if (!looksLikeHtml(raw)) {
    return (
      <p
        className={`whitespace-pre-wrap leading-relaxed text-foreground/70 ${className}`.trim()}
      >
        {raw}
      </p>
    );
  }

  const html = descriptionToEditorHtml(raw);
  return (
    <div
      className={`property-desc-html leading-relaxed text-foreground/70 ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
