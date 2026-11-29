/**
 * Wspólne typy i stałe panelu biura.
 */
"use client";

export type Tab = "demo" | "data" | "domains" | "admins" | "actions";

export const STATE = {
  active: ["green", "Aktywne"],
  suspended: ["amber", "Zawieszone"],
  deleted: ["stone", "Usunięte"],
} as const;
