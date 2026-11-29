/**
 * Czyste operacje na liście modułów (wstawianie, przenoszenie, duplikowanie, edycja).
 */

import { newModuleId } from "./factory";
import { MAX_MODULES } from "./meta";
import { ModuleStyle, SiteModule } from "./model";

/* ------------------------------------------------------------------ */
/* Operacje na liście modułów — czyste funkcje (łatwe do testowania    */
/* i potrzebne do historii cofnij/ponów).                              */
/* ------------------------------------------------------------------ */

export function insertModule(
  modules: SiteModule[],
  mod: SiteModule,
  index: number,
): SiteModule[] {
  if (modules.length >= MAX_MODULES) return modules;
  const at = Math.max(0, Math.min(index, modules.length));
  return [...modules.slice(0, at), mod, ...modules.slice(at)];
}

/**
 * Przeniesienie modułu na pozycję `toIndex`, gdzie toIndex to indeks
 * "szczeliny" w ORYGINALNEJ liście (0 = przed pierwszym, n = na końcu).
 */
export function moveModuleToSlot(
  modules: SiteModule[],
  id: string,
  toIndex: number,
): SiteModule[] {
  const from = modules.findIndex((m) => m.id === id);
  if (from < 0) return modules;
  let to = Math.max(0, Math.min(toIndex, modules.length));
  if (from < to) to -= 1;
  if (from === to) return modules;
  const next = [...modules];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function moveModuleBy(
  modules: SiteModule[],
  id: string,
  delta: number,
): SiteModule[] {
  const from = modules.findIndex((m) => m.id === id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= modules.length) return modules;
  const next = [...modules];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function duplicateModule(
  modules: SiteModule[],
  id: string,
): { modules: SiteModule[]; newId: string | null } {
  const index = modules.findIndex((m) => m.id === id);
  if (index < 0 || modules.length >= MAX_MODULES) {
    return { modules, newId: null };
  }
  // structuredClone — głęboka kopia (np. tablica items w statystykach).
  const copy = structuredClone(modules[index]);
  copy.id = newModuleId();
  return { modules: insertModule(modules, copy, index + 1), newId: copy.id };
}

export function removeModule(modules: SiteModule[], id: string): SiteModule[] {
  return modules.filter((m) => m.id !== id);
}

export function toggleModule(modules: SiteModule[], id: string): SiteModule[] {
  return modules.map((m) =>
    m.id === id ? { ...m, enabled: m.enabled === false } : m,
  );
}

export function updateModuleStyle(
  modules: SiteModule[],
  id: string,
  patch: Partial<ModuleStyle>,
): SiteModule[] {
  return modules.map((m) =>
    m.id === id ? { ...m, style: { ...(m.style ?? {}), ...patch } } : m,
  );
}

/**
 * Ustawienie pola treści. Obsługuje proste ścieżki typu "items.1.value"
 * (edycja pojedynczej statystyki z podglądu).
 */
export function updateModuleProp(
  modules: SiteModule[],
  id: string,
  path: string,
  value: unknown,
): SiteModule[] {
  return modules.map((m) => {
    if (m.id !== id) return m;
    const props = structuredClone(m.props) as Record<string, unknown>;
    const parts = path.split(".");
    let target: Record<string, unknown> | unknown[] = props;
    for (let i = 0; i < parts.length - 1; i++) {
      const key = parts[i];
      const cur = target as Record<string, unknown>;
      const next = cur[key];
      if (!next || typeof next !== "object") {
        cur[key] = Number.isFinite(Number(parts[i + 1])) ? [] : {};
      }
      target = cur[key] as Record<string, unknown>;
    }
    (target as Record<string, unknown>)[parts[parts.length - 1]] = value;
    return { ...m, props } as SiteModule;
  });
}
