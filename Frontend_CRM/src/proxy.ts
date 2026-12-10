/** Proxy Next.js (dawniej middleware) */

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  AUTH_COOKIES,
  PLATFORM_ADMIN_PATH,
  ROOT_DOMAIN,
} from "@/lib/core/config";
import { setAuthCookies } from "@/lib/auth/cookies";
import { refreshAccessToken } from "@/lib/auth/silent-refresh";
import { parseHost, TENANT_HEADERS } from "@/lib/core/host";

/** Dopina nagłówki biura (kind, slug, host) do żądania */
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

  // nagłówki ustawia tylko proxy (klient nie może ich podstawić)
  if (tenant.kind === "tenant" && tenant.custom) {
    headers.set(TENANT_HEADERS.custom, "1");
  } else {
    headers.delete(TENANT_HEADERS.custom);
  }
  headers.set(
    TENANT_HEADERS.path,
    `${request.nextUrl.pathname}${request.nextUrl.search}`,
  );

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

/** Ścieżki panelu (z aliasami /panel i /app) i jego API */
function isCrmPath(path: string): boolean {
  return /^\/(crm|panel|app|api\/crm)(\/|$)/.test(path);
}

/** Panel CRM i jego API nie mogą trafić do wyszukiwarek, niezależnie od robots.txt */
function hideCrmFromSearch(request: NextRequest, response: NextResponse) {
  if (isCrmPath(request.nextUrl.pathname)) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }
  return response;
}

/** Token dostępu żyje krótko */
export async function proxy(request: NextRequest) {
  return hideCrmFromSearch(request, await handle(request));
}

async function handle(request: NextRequest) {
  const host = request.headers.get("host") ?? ROOT_DOMAIN;
  const path = request.nextUrl.pathname;
  const tenant = parseHost(host, ROOT_DOMAIN);
  const refresh = request.cookies.get(AUTH_COOKIES.refresh)?.value;
  const needsRefresh =
    tenant.kind === "tenant" &&
    !tenant.custom &&
    isCrmPath(path) &&
    !path.startsWith("/crm/login") &&
    !path.startsWith("/api/crm/auth") &&
    !request.cookies.get(AUTH_COOKIES.access)?.value &&
    Boolean(refresh);
  if (needsRefresh && tenant.kind === "tenant") {
    const access = await refreshAccessToken(tenant.host, refresh as string);
    if (access) {
      request.cookies.set(AUTH_COOKIES.access, access);
      const response = route(request);
      setAuthCookies(response, { access, refresh: refresh as string });
      return response;
    }
  }
  return route(request);
}

function route(request: NextRequest) {
  const host = request.headers.get("host") ?? ROOT_DOMAIN;
  const path = request.nextUrl.pathname;
  const tenant = parseHost(host, ROOT_DOMAIN);

  // zarezerwowane schematy PostGIS
  if (tenant.kind === "reserved") {
    return redirectRoot(request);
  }

  // panel administratora platformy: tylko pod ukrytym adresem na domenie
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

  // domena klienta obsługuje tylko stronę publiczną
  if (tenant.kind === "tenant" && tenant.custom && isCrmPath(path)) {
    return new NextResponse(null, { status: 404 });
  }

  // pliki statyczne i API
  if (
    path.startsWith("/_next") ||
    path.startsWith("/api") ||
    path.startsWith("/favicon") ||
    path.includes(".")
  ) {
    return next(request, host);
  }

  // już wewnętrzne ścieżki /saas, /site i /crm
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

    // prosta bramka CRM: bez ciasteczka JWT przekierowanie do logowania
    if (tenant.kind === "tenant" && path.startsWith("/crm")) {
      const isLogin =
        path === "/crm/login" ||
        path.startsWith("/crm/login/") ||
        path === "/crm/enter"; // wejście operatora platformy (jednorazowy kod)
      const hasAccess = Boolean(
        request.cookies.get(AUTH_COOKIES.access)?.value,
      );

      // wymuszamy logowanie tylko wtedy, gdy brakuje JWT
      if (!isLogin && !hasAccess) {
        const login = new URL("/crm/login", request.url);
        login.searchParams.set("next", path);
        return NextResponse.redirect(login);
      }
    }

    return next(request, host);
  }

  // domena platformy SaaS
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

  // subdomena biura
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
