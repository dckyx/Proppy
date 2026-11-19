/**
 * Po zapisie oferty w CRM czyścimy cache strony publicznej,
 * żeby WWW od razu pokazywała nowe dane (mapa, adres, status).
 */

import { revalidatePath, revalidateTag } from "next/cache";
import { parseHost } from "@/lib/host";

export function revalidatePublicListings(
  host: string,
  opts?: { slug?: string | null; id?: number | string | null },
) {
  const tenant = parseHost(host);
  if (tenant.kind !== "tenant") return;

  const slug = tenant.slug;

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
