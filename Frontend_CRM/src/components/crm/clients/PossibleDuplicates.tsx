/**
 * Podpowiedź przy tworzeniu klienta: „taka osoba już jest w bazie”.
 * Niczego nie blokuje — ten sam klient może wrócić np. po kolejną nieruchomość.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Users } from "@/components/crm/icons";
import { listClients, type CrmClientOption } from "@/lib/crm/properties";

type PossibleDuplicatesProps = {
  firstName: string;
  lastName: string;
};

export function PossibleDuplicates({
  firstName,
  lastName,
}: PossibleDuplicatesProps) {
  const query = `${firstName.trim()} ${lastName.trim()}`.trim();
  const [found, setFound] = useState<{
    query: string;
    items: CrmClientOption[];
  } | null>(null);

  useEffect(() => {
    if (firstName.trim().length < 2 || lastName.trim().length < 2) return;
    const timer = window.setTimeout(() => {
      listClients({ q: query })
        .then((r) => setFound({ query, items: r.results.slice(0, 3) }))
        .catch(() => setFound(null));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [firstName, lastName, query]);

  const items = found?.query === query ? found.items : [];
  if (items.length === 0) return null;

  return (
    <div className="animate-fade-in flex items-start gap-3 rounded-md border border-sky-200 bg-sky-50 px-3 py-2.5 text-xs text-sky-950">
      <Users
        size={16}
        strokeWidth={1.75}
        aria-hidden
        className="mt-0.5 shrink-0"
      />
      <div className="space-y-1">
        <p>
          W bazie jest już klient o tych danych. Możesz mimo to utworzyć nowy
          rekord, np. gdy wraca po kolejną nieruchomość.
        </p>
        <ul className="flex flex-wrap gap-x-3 gap-y-1">
          {items.map((c) => (
            <li key={c.id}>
              <Link
                href={`/crm/clients/${c.id}`}
                target="_blank"
                className="font-medium underline-offset-2 hover:underline"
              >
                {c.first_name} {c.last_name}
                {c.email ? ` · ${c.email}` : c.phone ? ` · ${c.phone}` : ""}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
