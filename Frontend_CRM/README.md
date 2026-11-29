# Frontend — Next.js

Aplikacja Next.js (App Router, TypeScript, Tailwind CSS 4) obsługująca trzy
„strony” pod jednym adresem. Który widok zobaczysz, zależy od **hosta** —
decyduje o tym `src/proxy.ts`.

| Host | Trasa | Opis |
|---|---|---|
| `localhost:3000` | `/saas` | strona platformy, rejestracja biura |
| `biuro.localhost:3000` | `/site` | publiczna wizytówka biura z ofertami |
| `biuro.localhost:3000/crm` | `/crm` | panel CRM (po zalogowaniu) |

## Uruchomienie lokalne

```bash
cp .env.example .env.local
npm install
npm run dev
```

Potrzebny działający backend (`NEXT_PUBLIC_API_URL`, domyślnie `http://localhost:8000`).
Najprościej uruchomić całość z katalogu głównego: `docker compose up --build`.

## Struktura `src/`

```
src/
├── app/                 trasy (grupy: (saas), (public-site), (crm), (platform)) i route handlers /api
├── proxy.ts             wybór widoku po hoście (SaaS / wizytówka / CRM)
├── components/
│   ├── crm/             panel CRM, podział wg funkcji
│   │   ├── shell/       układ panelu: menu, nagłówek strony, powiadomienia
│   │   ├── auth/        logowanie, zmiana hasła, kontekst użytkownika
│   │   ├── settings/    ustawienia biura, profil, motyw panelu
│   │   ├── site-editor/ edytor strony publicznej
│   │   ├── ui/          wspólne elementy: pole formularza, karta, przyciski, tabela, okna
│   │   └── …            oferty, klienci, kalendarz, umowy, pulpit, zadania, zespół
│   ├── site/            strona publiczna biura
│   │   ├── offers/      karta oferty, galeria, filtry, mapa, ulubione
│   │   ├── layout/      nagłówek, stopka, zespół, szkielet strony
│   │   ├── modules/     renderer modułów strony (hero, oferty, tekst, kontakt…)
│   │   └── editor/      edycja na miejscu i podgląd w edytorze
│   ├── saas/            strona platformy (oferta, cennik, rejestracja)
│   ├── platform/        panel administratora platformy
│   ├── legal/           polityki, baner cookies, ładowanie analityki
│   ├── shared/          drobne wspólne elementy (błędy, baner demo, znacznik gorącej oferty)
│   ├── ui/              ogólne elementy interfejsu (przełącznik, zdjęcia, Turnstile)
│   └── vendor/          kod zewnętrzny wklejony 1:1 (React Bits), pomijany przez lint
├── lib/
│   ├── crm/             funkcje wywołujące API (jeden plik na zasób) + http.ts
│   ├── auth/            sesja, ciasteczka, ciche odświeżanie tokenu
│   ├── core/            infrastruktura: klient API, konfiguracja, host, ponawianie uploadu
│   ├── i18n/            tłumaczenia PL/EN
│   ├── platform/        konsola administratora platformy i strona SaaS
│   ├── privacy/         zgoda na cookies, identyfikator odwiedzającego
│   └── site/            strona publiczna: motyw, SEO, filtry ofert, layout/ i editor/
├── schemas/             walidacja formularzy (zod)
└── types/               typy domenowe zgodne z API
```

## Jak działa komunikacja z API

Przeglądarka nigdy nie woła Django bezpośrednio. Wszystkie zapytania CRM idą na
`/api/crm/*` (route handler w `app/api/crm/[...path]`), który dokłada token JWT z
ciasteczka `httpOnly` i przekazuje żądanie dalej. Dzięki temu token nie jest
dostępny dla JavaScriptu w przeglądarce.

Funkcje typu `listClients()` czy `updateProperty()` w `lib/crm/*.ts` korzystają z
jednego klienta — `lib/crm/http.ts` (`crmFetch` + `CrmApiError`).

## Zasady interfejsu

- Wspólne style pól i przycisków: `components/crm/ui` (`inputClass`, `buttonClass`).
- Układ ekranów edycji: kolumna główna : panel boczny ≈ 1,618 : 1 (`layout-golden`).
- Animacje respektują `prefers-reduced-motion`.

## Testy

```bash
npm run test:e2e   # Playwright — oferta na wizytówce → lead → widoczny w CRM
```
