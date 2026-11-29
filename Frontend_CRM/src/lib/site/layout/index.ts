/**
 * Układ strony publicznej biura: moduły per strona.
 *
 * Układ jest zapisywany w Agency.site_layout (JSON) jako
 *   { pages: { home: SiteModule[], about: ..., contact: ..., privacy: ... } }
 * Stary format { homepage: [...] } jest nadal wczytywany (migracja w normalizeSiteLayout).
 * Każdy moduł ma typ, treść (props) i styl (style).
 *
 * Podział: model (typy), meta (stałe), fields (formularz), factory (domyślne wartości),
 * normalize (wczytanie i zapis), operations (zmiany na liście).
 */

export * from "./model";
export * from "./meta";
export * from "./fields";
export * from "./factory";
export * from "./normalize";
export * from "./operations";
