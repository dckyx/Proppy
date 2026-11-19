"use client";

import type { ReactNode } from "react";

/** Sekcja na całą szerokość okna (strona SaaS ma wąską kolumnę treści). */
export function Bleed({
  children,
  className = "",
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={`relative left-1/2 w-screen max-w-[100vw] -translate-x-1/2 ${className}`}
    >
      {children}
    </section>
  );
}
