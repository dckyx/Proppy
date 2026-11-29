# EstateCRM — system CRM dla biur nieruchomości (SaaS)

Praca inżynierska. Wielodostępna aplikacja (multi-tenant), w której każde biuro
nieruchomości dostaje własne: **panel CRM**, **stronę wizytówkę** z ofertami oraz
subdomenę. Platforma ma też własną stronę **SaaS** (oferta, rejestracja biura).

## Architektura w skrócie

```
Przeglądarka
   │  biuro.localhost:3000 / localhost:3000
   ▼
Next.js (Frontend_CRM)  ── proxy.ts rozpoznaje host i kieruje na:
   │                        • /saas   – strona platformy
   │                        • /site   – wizytówka biura (publiczna)
   │                        • /crm    – panel CRM (po zalogowaniu)
   │  /api/crm/*  – proxy dokładające token JWT z ciasteczka
   ▼
Django REST (Backend_CRM) + django-tenants
   │  jedno biuro = jeden schemat PostgreSQL (izolacja danych)
   ├── PostgreSQL + PostGIS   (oferty, mapa, współrzędne)
   ├── Redis + Celery         (wyceny RCN, eksport na portale)
   └── Media (dysk lub AWS S3)
```

**Dlaczego tak:** osobny schemat bazy dla każdego biura gwarantuje, że dane
klientów różnych biur nie mogą się pomieszać, a pojedyncza aplikacja obsługuje
wszystkie biura (tańsze utrzymanie niż osobna instalacja dla każdego).

## Najważniejsze funkcje

| Obszar | Co robi |
|---|---|
| Oferty | Mieszkania, domy, działki; galeria, dokumenty, lokalizacja na mapie, edytor opisu |
| Klienci i leady | Kupujący / sprzedający, wymagania, zapytania z wizytówki |
| Dopasowania | Ocena 0–100 oferty do wymagań klienta (cena, powierzchnia, odległość) |
| Wycena | Średnie ceny z Rejestru Cen Nieruchomości (RCN) z okolicy oferty |
| Kalendarz i zadania | Spotkania, prezentacje, zadania agentów |
| Wizytówka biura | Edytor stron (moduły, motyw, język), filtry ofert na mapie |
| Platforma SaaS | Rejestracja biura, tworzenie schematu i subdomeny |

## Struktura repozytorium

```
Inżynierka/
├── Frontend_CRM/     Next.js (App Router) + TypeScript + Tailwind
├── Backend_CRM/      Django + DRF + django-tenants
├── docker-compose.yml       stack deweloperski
├── docker-compose.prod.yml stack produkcyjny (Cloudflare Tunnel), zob. docs/DEPLOY.md
├── docs/             DOCKER.md, DEPLOY.md, DEPLOY-PI.md (uruchomienie i wdrożenie)
└── thesis/           materiały do pracy (diagramy, analizy) — poza kodem, nie w gicie
```

Szczegóły w `Frontend_CRM/README.md` i `Backend_CRM/README.md`.

## Uruchomienie

```bash
cp .env.docker.example .env      # opcjonalnie
docker compose up --build
```

- SaaS: http://localhost:3000
- Biuro demo (wizytówka / CRM): http://biuro.localhost:3000 , `/crm`
- API: http://localhost:8000

Pełny opis i opcjonalny AWS S3: `docs/DOCKER.md`.
