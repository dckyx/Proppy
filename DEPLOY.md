# Wdrożenie na serwer z Cloudflare Tunnel

Stack: PostGIS, Redis, Django (gunicorn), Celery, Next.js, `cloudflared`. Żaden port nie jest otwarty
na świat, cały ruch wchodzi przez tunel wychodzący do Cloudflare.

**Wymagania:** serwer Linux z Dockerem (min. 4 GB RAM), domena dodana do Cloudflare (plan Free),
konto AWS S3 na zdjęcia i dokumenty (bez S3 pliki nie będą dostępne z przeglądarki).

## 1. Domena w Cloudflare
1. Dodaj domenę w Cloudflare (Add a site, plan Free) i u rejestratora ustaw podane serwery nazw.
2. Poczekaj, aż status domeny zmieni się na Active.

## 2. Tunel
1. Cloudflare, Zero Trust, Networks, Tunnels, Create a tunnel (Cloudflared). Skopiuj **token**.
2. W zakładce Public Hostname dodaj dwa wpisy, oba z usługą `http://frontend:3000`:
   - `twoja-domena.pl`
   - `*.twoja-domena.pl` (strony i CRM-y biur działają na subdomenach)
3. Jeśli panel nie utworzył rekordu dla wildcard, dodaj w DNS rekord CNAME `*` na `<ID-tunelu>.cfargotunnel.com`
   (proxied). Darmowy certyfikat Cloudflare pokrywa jeden poziom subdomen (`biuro.domena.pl`).

## 3. Turnstile (opcjonalnie, zalecane)
Panel Cloudflare, Turnstile, Add widget, hostname: `twoja-domena.pl` (obejmuje subdomeny). Klucze
wpisz do `.env.prod`. Puste klucze wyłączają CAPTCHA.

## 4. Serwer
```bash
git clone <URL-repozytorium> proppy && cd proppy
cp .env.prod.example .env.prod      # uzupełnij: DOMAIN, SECRET_KEY, POSTGRES_PASSWORD, TUNNEL_TOKEN, S3, ...
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
docker compose -f docker-compose.prod.yml --env-file .env.prod logs -f backend   # czekaj na migracje
```
Strona: `https://twoja-domena.pl`. Pierwsze budowanie trwa kilka minut.

## 5. Konto operatora platformy (passkey)
```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod exec backend \
  python manage.py create_platform_admin --username TWOJ_LOGIN
```
Potem wejdź na `https://twoja-domena.pl/admin`, zaloguj się loginem i hasłem i dodaj odcisk palca.
Passkey jest związany z `DOMAIN`. Po zmianie domeny trzeba go zarejestrować od nowa
(`--reset-fingerprints`).

## 6. Biuro demo
W panelu `/admin`: Biura i domeny, Nowe demo. Wejście do CRM biura: szuflada biura, Akcje, Wejdź.

## Utrzymanie
- Aktualizacja: `git pull` i ponownie `up -d --build`.
- Zmiana `DOMAIN` lub klucza Turnstile wymaga przebudowy frontendu (`--build`), bo wartości `NEXT_PUBLIC_*` są wbijane w build.
- Kopia bazy: `docker compose -f docker-compose.prod.yml exec db pg_dump -U crm_user crm_db > backup.sql`.
- `.env.prod` zawiera sekrety, nie commituj go (jest w `.gitignore`).
