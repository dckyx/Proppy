/** Wczytywanie i zapis układu: zamiana starego formatu, porządkowanie i zapis */

import { createModule, defaultSitePages } from "./factory";
import { MODULE_FIELDS } from "./fields";
import { MAX_MODULES, MODULE_TYPES, SITE_PAGE_KEYS, isModuleAllowed } from "./meta";
import { SiteLayout, SiteModule, SiteModuleType, SitePageKey, SitePages } from "./model";
import { L, toLocalized } from "@/lib/site/localized";

function localizeModuleProps(
  type: SiteModuleType,
  props: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...props };
  for (const field of MODULE_FIELDS[type]) {
    if (!field.localized) continue;
    if (field.key in next) next[field.key] = toLocalized(next[field.key]);
  }
  if (type === "stats" && Array.isArray(next.items)) {
    next.items = next.items.map((item) => {
      if (!item || typeof item !== "object") {
        return { value: L(""), label: L("") };
      }
      const row = item as Record<string, unknown>;
      return {
        value: toLocalized(row.value),
        label: toLocalized(row.label),
      };
    });
  }
  return next;
}

/** Oczyszczenie listy modułów z surowego JSON-a */
function normalizeModuleList(raw: unknown): SiteModule[] {
  if (!Array.isArray(raw)) return [];
  const modules: SiteModule[] = [];
  for (const item of raw.slice(0, MAX_MODULES)) {
    if (!item || typeof item !== "object") continue;
    const m = item as SiteModule;
    if (typeof m.id !== "string" || !MODULE_TYPES.includes(m.type)) continue;
    const defaults = createModule(m.type);
    const merged = {
      ...defaults.props,
      ...((m.props as object) ?? {}),
    } as Record<string, unknown>;
    modules.push({
      ...m,
      enabled: m.enabled !== false,
      style: { ...(m.style && typeof m.style === "object" ? m.style : {}) },
      props: localizeModuleProps(m.type, merged),
    } as SiteModule);
  }
  return modules;
}

/** Bezpieczne wczytanie układu z API */
export function normalizeSiteLayout(
  raw: unknown,
  agencyName?: string,
): SiteLayout {
  const defaults = defaultSitePages(agencyName);
  if (!raw || typeof raw !== "object") {
    return { pages: defaults, homepage: defaults.home };
  }

  const obj = raw as {
    pages?: Partial<Record<SitePageKey, unknown>>;
    homepage?: unknown;
  };

  const pages = { ...defaults };

  // nowy format: pages.{home,about,...}
  if (obj.pages && typeof obj.pages === "object") {
    for (const key of SITE_PAGE_KEYS) {
      if (key in obj.pages) {
        pages[key] = normalizeModuleList(obj.pages[key]).filter((m) =>
          isModuleAllowed(key, m.type),
        );
      }
    }
  }

  // stary format: homepage na górze (nadpisuje pages.home, gdy nie jest pusty)
  const legacyHome = normalizeModuleList(obj.homepage).filter((m) =>
    isModuleAllowed("home", m.type),
  );
  if (legacyHome.length) pages.home = legacyHome;

  return { pages, homepage: pages.home };
}

/** Zapis do API */
export function serializeSiteLayout(pages: SitePages): SiteLayout {
  return { pages, homepage: pages.home };
}
