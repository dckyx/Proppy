/**
 * Anonimowy identyfikator odwiedzającego (cookie własne `proppy_vid`, 1 rok).
 * Tworzymy go WYŁĄCZNIE po zgodzie na cookies analityczne; służy do liczenia
 * unikalnych wyświetleń ofert. Wycofanie zgody usuwa ciasteczko.
 */
"use client";

const COOKIE = "proppy_vid";
const MAX_AGE = 60 * 60 * 24 * 365;

function read(): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}

export function getOrCreateVisitorId(): string {
  const existing = read();
  if (existing) return existing;
  const id = crypto.randomUUID();
  document.cookie = `${COOKIE}=${id}; path=/; max-age=${MAX_AGE}; SameSite=Lax`;
  return id;
}

export function clearVisitorId() {
  document.cookie = `${COOKIE}=; path=/; max-age=0; SameSite=Lax`;
}
