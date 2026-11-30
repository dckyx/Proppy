/** Element, do którego trafiają okna i dymki */
const THEME_ROOTS = ["[data-crm-mode]", "[data-agency-shell]"];

export function portalRoot(): HTMLElement {
  for (const selector of THEME_ROOTS) {
    const el = document.querySelector<HTMLElement>(selector);
    if (el) return el;
  }
  return document.body;
}
