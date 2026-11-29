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

## 6. Analityka Microsoft Clarity (opcjonalnie)
1. Załóż projekt na clarity.microsoft.com i skopiuj jego ID (krótki ciąg znaków).
2. Wpisz go do `.env.prod` jako `NEXT_PUBLIC_CLARITY_ID` i przebuduj frontend (`up -d --build`).
3. Skrypt Clarity ładuje się dopiero po zgodzie odwiedzającego na cookies analityczne. Bez tego ID
   analityka jest wyłączona, a polityka cookies pomija sekcję o Clarity.
4. Uzupełnij dane administratora platformy (adres) w politykach cookies i prywatności, jeśli
   jeszcze ich nie ma.

## 7. Biuro demo
W panelu `/admin`: Biura i domeny, Nowe demo. Wejście do CRM biura: szuflada biura, Akcje, Wejdź.

## Aktualizacja istniejącej instalacji
```bash
git pull
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
docker compose -f docker-compose.prod.yml --env-file .env.prod logs -f backend   # czekaj na migracje
```
Co robi ta aktualizacja i na co uważać:
- **Migracje** uruchamiają się same przy starcie backendu (`migrate_schemas` dla schematu wspólnego
  i każdego biura). Przed większą aktualizacją zrób kopię bazy (sekcja „Utrzymanie”).
- **`--build` jest obowiązkowe.** Frontend wbija w build wartości `NEXT_PUBLIC_*`, a nagłówek
  Content-Security-Policy jest częścią konfiguracji Next.js. Bez przebudowy zmiany nie zadziałają.
- **Backend** ma teraz trwałe połączenia z bazą i wyłączony JIT PostgreSQL (szybsza lista ofert).
  Wchodzi to w życie po restarcie kontenera, który robi `up -d --build`. Czas życia połączenia
  zmienisz zmienną `DB_CONN_MAX_AGE` (domyślnie 60 s; `0` wyłącza).
- **Adres klienta w limitach żądań** pochodzi z nagłówka `X-Client-IP`, który ustawia frontend.
  `TRUST_CLIENT_IP_HEADER` jest domyślnie włączone i tak ma zostać, bo Django nie jest wystawiony
  na świat. Ustaw `0` tylko wtedy, gdy kiedykolwiek wystawisz backend bezpośrednio.
- **Sesje:** token dostępu żyje 30 minut i jest odnawiany po cichu tokenem odświeżającym (7 dni).
  Zmiana hasła unieważnia wcześniej wydane tokeny, więc użytkownik zostanie wylogowany.
- **Zdjęcia:** przesyłane pliki są sprawdzane po zawartości, a opisy ofert czyszczone z niebezpiecznego
  HTML. Starych danych to nie zmienia.

## Utrzymanie
- Aktualizacja: sekcja powyżej.
- Zmiana `DOMAIN`, klucza Turnstile lub `NEXT_PUBLIC_CLARITY_ID` wymaga przebudowy frontendu (`--build`), bo wartości `NEXT_PUBLIC_*` są wbijane w build.
- Kopia bazy: `docker compose -f docker-compose.prod.yml exec db pg_dump -U crm_user crm_db > backup.sql`.
- `.env.prod` zawiera sekrety, nie commituj go (jest w `.gitignore`).
