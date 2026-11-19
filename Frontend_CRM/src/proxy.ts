/**
 * Proxy Next.js (dawniej middleware) — routing po hoście.
 *
 * - domena główna → SaaS (/saas)
 * - subdomena biura → strona publiczna (/site) albo CRM (/crm)
 */

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AUTH_COOKIES, PLATFORM_ADMIN_PATH, ROOT_DOMAIN } from "@/lib/config";
import { parseHost, TENANT_HEADERS } from "@/lib/host";

/** Dopina nagłówki tenanta (kind / slug / host) do requestu. */
function withTenant(request: NextRequest, host: string) {
  const tenant = parseHost(host, ROOT_DOMAIN);
  const headers = new Headers(request.headers);

  headers.set(
    TENANT_HEADERS.kind,
    tenant.kind === "reserved" ? "saas" : tenant.kind,
  );
  headers.set(TENANT_HEADERS.host, tenant.host);

  if (tenant.kind === "tenant") {
    headers.set(TENANT_HEADERS.slug, tenant.slug);
  } else {
    headers.delete(TENANT_HEADERS.slug);
  }

  return headers;
}

function next(request: NextRequest, host: string) {
  return NextResponse.next({ request: { headers: withTenant(request, host) } });
}

function rewrite(request: NextRequest, host: string, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  return NextResponse.rewrite(url, {
    request: { headers: withTenant(request, host) },
  });
}

function redirectRoot(request: NextRequest) {
  const root = ROOT_DOMAIN.includes(":")
    ? ROOT_DOMAIN
    : `${ROOT_DOMAIN}:${request.nextUrl.port || "3000"}`;
  return NextResponse.redirect(`${request.nextUrl.protocol}//${root}/`);
}

export function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? ROOT_DOMAIN;
  const path = request.nextUrl.pathname;
  const tenant = parseHost(host, ROOT_DOMAIN);

  // Zarezerwowane schematy PostGIS — nie są biurami
  if (tenant.kind === "reserved") {
    return redirectRoot(request);
  }

  // Panel administratora platformy: tylko pod ukrytym adresem na domenie głównej.
  // Wewnętrzna ścieżka nie jest dostępna wprost.
  if (path.startsWith("/platform-console")) {
    return new NextResponse(null, { status: 404 });
  }
  if (
    tenant.kind === "saas" &&
    (path === PLATFORM_ADMIN_PATH || path.startsWith(`${PLATFORM_ADMIN_PATH}/`))
  ) {
    const response = rewrite(request, host, "/platform-console");
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  // Statyczne / API — tylko dopnij nagłówki tenanta
  if (
    path.startsWith("/_next") ||
    path.startsWith("/api") ||
    path.startsWith("/favicon") ||
    path.includes(".")
  ) {
    return next(request, host);
  }

  // Już wewnętrzne ścieżki /saas | /site | /crm
  if (
    path.startsWith("/saas") ||
    path.startsWith("/site") ||
    path.startsWith("/crm")
  ) {
    if (
      tenant.kind === "saas" &&
      (path.startsWith("/site") || path.startsWith("/crm"))
    ) {
      return NextResponse.redirect(new URL("/saas", request.url));
    }
    if (tenant.kind === "tenant" && path.startsWith("/saas")) {
      return NextResponse.redirect(new URL("/", request.url));
    }

    // Prosta bramka CRM: bez ciasteczka JWT → logowanie
    if (tenant.kind === "tenant" && path.startsWith("/crm")) {
      const isLogin =
        path === "/crm/login" ||
        path.startsWith("/crm/login/") ||
        path === "/crm/enter"; // wejście operatora platformy (jednorazowy kod)
      const hasAccess = Boolean(
        request.cookies.get(AUTH_COOKIES.access)?.value,
      );

      // Tylko wymuś login gdy brak JWT. Nie bounce'uj login→dashboard
      // wyłącznie po ciasteczku — przy martwym Django /me pada i powstaje pętla 307.
      if (!isLogin && !hasAccess) {
        const login = new URL("/crm/login", request.url);
        login.searchParams.set("next", path);
        return NextResponse.redirect(login);
      }
    }

    return next(request, host);
  }

  // Domena platformy SaaS
  if (tenant.kind === "saas") {
    if (
      path.startsWith("/crm") ||
      path.startsWith("/panel") ||
      path.startsWith("/app")
    ) {
      return NextResponse.redirect(new URL("/saas", request.url));
    }
    return rewrite(request, host, path === "/" ? "/saas" : `/saas${path}`);
  }

  // Subdomena biura — strona WWW albo aliasy do CRM
  if (path.startsWith("/panel") || path.startsWith("/app")) {
    return rewrite(
      request,
      host,
      path.replace(/^\/(panel|app)/, "/crm") || "/crm",
    );
  }
  if (path.startsWith("/crm")) {
    return next(request, host);
  }
  return rewrite(request, host, path === "/" ? "/site" : `/site${path}`);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
