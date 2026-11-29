/**
 * Po zapisie oferty w CRM czyścimy cache strony publicznej,
 * żeby WWW od razu pokazywała nowe dane (mapa, adres, status).
 */

import { revalidatePath, revalidateTag } from "next/cache";
import { apiGet } from "@/lib/core/api";
import { parseHost } from "@/lib/core/host";

type RevalidateOpts = { slug?: string | null; id?: number | string | null };

/**
 * Czyści cache strony publicznej biura. Strona pod domeną klienta taguje cache
 * nazwą swojej domeny (nie slugiem biura), więc czyścimy też tagi każdej z nich.
 */
export async function revalidatePublicListings(
  host: string,
  opts?: RevalidateOpts,
) {
  const tenant = parseHost(host);
  if (tenant.kind !== "tenant") return;

  revalidateFor(tenant.slug, opts);

  try {
    const profile = await apiGet<{ custom_domains?: string[] }>(
      host,
      "/api/public/agency/",
      { auth: false, revalidate: 0 },
    );
    for (const domain of profile.custom_domains ?? []) {
      revalidateFor(domain.toLowerCase(), opts);
    }
  } catch {
    // Brak profilu nie może blokować zapisu w CRM; cache i tak wygasa po 60 s.
  }
}

function revalidateFor(slug: string, opts?: RevalidateOpts) {
  revalidateTag(`properties:${slug}`, { expire: 0 });
  revalidateTag(`agency:${slug}`, { expire: 0 });
  revalidateTag(`bootstrap:${slug}`, { expire: 0 });

  if (opts?.slug) {
    revalidateTag(`property:${slug}:${opts.slug}`, { expire: 0 });
    revalidatePath(`/site/oferty/${opts.slug}`);
    revalidatePath(`/oferty/${opts.slug}`);
  }

  if (opts?.id != null && opts.id !== "") {
    revalidateTag(`property:${slug}:id:${opts.id}`, { expire: 0 });
  }

  revalidatePath("/site/oferty");
  revalidatePath("/oferty");
  revalidatePath("/site");
  revalidatePath("/");
}
