/**
 * Element, do którego trafiają okna, dymki i podpowiedzi renderowane przez portal.
 *
 * Motyw to zmienne CSS i klasa `dark` ustawione na elementach powłoki, a nie na
 * `body`: w panelu CRM na `CrmThemeProvider` (tryb jasny/ciemny, akcent), na
 * stronie publicznej na `AgencyShell` (kolory, czcionki, zaokrąglenia biura).
 * Portal do `document.body` leży poza nimi i traciłby motyw, więc montujemy go
 * w najbliższej powłoce, zaczynając od najbardziej szczegółowej.
 */
const THEME_ROOTS = ["[data-crm-mode]", "[data-agency-shell]"];

export function portalRoot(): HTMLElement {
  for (const selector of THEME_ROOTS) {
    const el = document.querySelector<HTMLElement>(selector);
    if (el) return el;
  }
  return document.body;
}
