"""
Dane demo: agenci, klienci, oferty (Warszawa i Białystok), wymagania, dopasowania.

Uruchomienie (w bazie biura):
  python manage.py tenant_command seed_demo_tenant --schema=hobby-housing
  python manage.py tenant_command seed_demo_tenant --schema=hobby-housing --clear
"""

from __future__ import annotations

import random
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import Point
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.tenant.crm.matching import run_matching_for_client
from datetime import timedelta

from django.utils import timezone

from apps.tenant.crm.models import (
    Appointment,
    Client,
    ClientRequirement,
    Lead,
    PropertyViewing,
    Task,
)
from apps.tenant.properties.property_writer import create_typed_property
from apps.tenant.properties.models import Property

User = get_user_model()

SEED_NOTE = "[seed-demo]"
RNG = random.Random(42)

FIRST = [
    "Anna", "Piotr", "Maria", "Tomasz", "Katarzyna", "Michał", "Agnieszka",
    "Jakub", "Magdalena", "Krzysztof", "Natalia", "Paweł", "Ewa", "Marcin",
    "Joanna", "Łukasz", "Aleksandra", "Mateusz", "Barbara", "Adam",
]
LAST = [
    "Nowak", "Kowalski", "Wiśniewski", "Wójcik", "Kowalczyk", "Kamiński",
    "Lewandowski", "Zieliński", "Szymański", "Woźniak", "Dąbrowski",
    "Kozłowski", "Jankowski", "Mazur", "Kwiatkowski", "Krawczyk", "Piotrowski",
]

WAW = [
    ("Mokotów", 21.03, 52.19, ["Puławska", "Wołoska", "Racławicka", "Independencji"]),
    ("Śródmieście", 21.012, 52.229, ["Marszałkowska", "Nowy Świat", "Krucza", "Hoża"]),
    ("Wola", 20.96, 52.23, ["Kasprzaka", "Górczewska", "Ordona", "Siedmiogrodzka"]),
    ("Praga-Północ", 21.04, 52.255, ["Targowa", "Ząbkowska", "Inżynierska", "Wileńska"]),
    ("Ursynów", 21.05, 52.14, ["Komisji Edukacji Narodowej", "Płaskowickiej", "Stryjeńskich"]),
    ("Bielany", 20.95, 52.28, ["Marymoncka", "Żeromskiego", "Conrada", "Wólczyńska"]),
    ("Ochota", 20.98, 52.21, ["Grójecka", "Banacha", "Wawelska", "Bitwy Warszawskiej"]),
]

BIA = [
    ("Centrum", 23.164, 53.132, ["Lipowa", "Sienkiewicza", "Rynek Kościuszki", "Malmeda"]),
    ("Bojary", 23.15, 53.145, ["Wyszyńskiego", "Piękna", "Składowa"]),
    ("Piasta", 23.185, 53.125, ["Piastowska", "Upalna", "Wierzbowa"]),
    ("Antoniuk", 23.125, 53.145, ["Antoniukowska", "Wierzbowa", "Hetmańska"]),
    ("Bacieczki", 23.105, 53.148, ["Wierzbowa", "Produkcyjna", "Nowa"]),
    ("Dziesięciny", 23.14, 53.155, ["Wiejska", "Ciołkowskiego"]),
]

STREETS_NUM = [str(n) for n in range(1, 120)]


def _email(prefix: str, i: int) -> str:
    return f"{prefix}.{i}@seed.hobby-housing.local"


def _home_address() -> dict[str, str]:
    """Przykładowy adres zamieszkania klienta w osobnych polach."""
    city = RNG.choice([WAW, BIA])
    _, _, _, streets = RNG.choice(city)
    code = "00" if city is WAW else "15"
    number = str(RNG.randint(1, 119))
    if RNG.random() < 0.3:
        number += RNG.choice(["A", "B", f"/{RNG.randint(1, 60)}"])
    return {
        "address_city": "Warszawa" if city is WAW else "Białystok",
        "address_postal_code": f"{code}-{RNG.randint(100, 999)}",
        "address_street": RNG.choice(streets),
        "address_house_number": number,
    }


def _phone() -> str:
    return f"+48{RNG.randint(500, 799)}{RNG.randint(100000, 999999)}"


def _jitter(lng: float, lat: float) -> tuple[float, float]:
    return (
        round(lng + RNG.uniform(-0.012, 0.012), 6),
        round(lat + RNG.uniform(-0.01, 0.01), 6),
    )


def _pick_city():
    if RNG.random() < 0.55:
        return "Warszawa", RNG.choice(WAW)
    return "Białystok", RNG.choice(BIA)


class Command(BaseCommand):
    help = "Losowe oferty/klienci dla tenanta (Warszawa + Białystok). Uruchamiaj przez tenant_command."

    def add_arguments(self, parser):
        parser.add_argument(
            "--clear",
            action="store_true",
            help=f"Usuń wcześniejsze dane z notatką {SEED_NOTE} / e-mailami @seed.hobby-housing.local",
        )
        parser.add_argument("--properties", type=int, default=28)
        parser.add_argument("--buyers", type=int, default=12)
        parser.add_argument("--sellers", type=int, default=10)
        parser.add_argument("--agents", type=int, default=3)
        parser.add_argument("--no-matching", action="store_true")

    def handle(self, *args, **options):
        from django.conf import settings
        from django.core.management.base import CommandError

        # domyślne hasła agentów są znane, więc ta komenda działa tylko przy DEBUG=1
        if not settings.DEBUG:
            raise CommandError("seed_demo_tenant działa tylko przy DEBUG=1.")
        self.run(options)

    def run(self, options, agent_password: str = "AgentSeed123!"):
        self.agent_password = agent_password
        if options.get("clear"):
            self._clear()

        with transaction.atomic():
            agents = self._ensure_agents(options["agents"])
            sellers = self._make_clients(
                options["sellers"], is_seller=True, is_buyer=False, agents=agents
            )
            buyers = self._make_clients(
                options["buyers"], is_seller=False, is_buyer=True, agents=agents
            )
            props = self._make_properties(options["properties"], sellers, agents)
            self._make_requirements(buyers)
            self._make_activity(agents, buyers, props)

        matched = 0
        if not options.get("no_matching"):
            for b in buyers:
                result = run_matching_for_client(b)
                matched += result.get("created", 0) + result.get("updated", 0)

        self.stdout.write(
            self.style.SUCCESS(
                f"Seed OK: agentów={len(agents)}, sprzedających={len(sellers)}, "
                f"kupujących={len(buyers)}, ofert={len(props)}, matching≈{matched}"
            )
        )

    def _clear(self):
        props = Property.objects.filter(owner__notes__contains=SEED_NOTE)
        n_p = props.count()
        Task.objects.filter(description__contains=SEED_NOTE).delete()
        props.delete()
        clients = Client.objects.filter(notes__contains=SEED_NOTE)
        n_c = clients.count()
        clients.delete()
        # agenci z seeda (bez admina)
        users = User.objects.filter(
            email__endswith="@seed.hobby-housing.local", role="user"
        )
        n_u = users.count()
        users.delete()
        self.stdout.write(f"Usunięto: oferty={n_p}, klienci={n_c}, agenci={n_u}")

    def _ensure_agents(self, n: int) -> list:
        admin = User.objects.filter(role="admin", deleted_at__isnull=True).first()
        agents: list = []
        if admin:
            agents.append(admin)

        existing = list(
            User.objects.filter(
                email__endswith="@seed.hobby-housing.local",
                role="user",
                deleted_at__isnull=True,
            )
        )
        agents.extend(existing)

        i = len(existing)
        while len([a for a in agents if a.role == "user"]) < n:
            i += 1
            first, last = RNG.choice(FIRST), RNG.choice(LAST)
            username = f"agent.seed.{i}"
            user = User.objects.create_user(
                username=username,
                email=_email("agent", i),
                password=self.agent_password,
                first_name=first,
                last_name=last,
                role="user",
                phone=_phone(),
            )
            agents.append(user)
            self.stdout.write(f"  + agent {user.get_full_name()} ({user.email})")

        return agents

    def _make_clients(self, n, *, is_seller, is_buyer, agents) -> list[Client]:
        out: list[Client] = []
        role = "seller" if is_seller else "buyer"
        for i in range(1, n + 1):
            first, last = RNG.choice(FIRST), RNG.choice(LAST)
            c = Client.objects.create(
                agent=RNG.choice(agents),
                first_name=first,
                last_name=last,
                email=_email(role, i + RNG.randint(100, 999)),
                phone=_phone(),
                **_home_address(),
                is_buyer=is_buyer,
                is_seller=is_seller,
                status=RNG.choice(["lead", "active", "active", "active"]),
                notes=f"{SEED_NOTE} losowy {'sprzedający' if is_seller else 'kupujący'}",
            )
            out.append(c)
        self.stdout.write(f"  + {n} klientów ({role})")
        return out

    def _make_properties(self, n, sellers, agents) -> list:
        out = []
        for i in range(1, n + 1):
            city, (district, lng0, lat0, streets) = _pick_city()
            lng, lat = _jitter(lng0, lat0)
            street = RNG.choice(streets)
            ptype = RNG.choices(
                ["flat", "house", "plot"], weights=[0.62, 0.28, 0.1], k=1
            )[0]
            tx = RNG.choices(["sale", "rent"], weights=[0.75, 0.25], k=1)[0]

            if ptype == "flat":
                area = round(RNG.uniform(28, 110), 1)
                rooms = RNG.randint(1, 5)
                if tx == "sale":
                    price = round(area * RNG.uniform(9500, 18500) * (1.15 if city == "Warszawa" else 0.72), -3)
                else:
                    price = round(area * RNG.uniform(45, 95) * (1.2 if city == "Warszawa" else 0.7), -1)
                title = f"Mieszkanie {rooms} pok. · {district}, {city}"
                desc = (
                    f"Przestronne mieszkanie w dzielnicy {district} ({city}). "
                    f"Powierzchnia {area} m², {rooms} pokoi. "
                    f"Lokalizacja blisko komunikacji i usług. {SEED_NOTE}"
                )
                details = {
                    "flat": {
                        "rooms": rooms,
                        "floor": RNG.randint(0, 10),
                        "total_floors": RNG.randint(4, 12),
                        "market_type": RNG.choice(["primary", "secondary"]),
                        "finish": RNG.choice(["to_renovate", "good", "high", "developer"]),
                        "build_year": RNG.randint(1970, 2024),
                        "ownership": "full_ownership",
                        "rent_admin": RNG.randint(350, 1200),
                    }
                }
            elif ptype == "house":
                area = round(RNG.uniform(90, 220), 1)
                plot = round(RNG.uniform(250, 900), 0)
                if tx == "sale":
                    price = round(
                        RNG.uniform(650_000, 2_400_000) * (1.1 if city == "Warszawa" else 0.65),
                        -3,
                    )
                else:
                    price = round(RNG.uniform(4500, 12000) * (1.15 if city == "Warszawa" else 0.7), -1)
                title = f"Dom {int(area)} m² · {district}, {city}"
                desc = (
                    f"Dom wolnostojący / bliźniak w {district} ({city}), "
                    f"działka ok. {int(plot)} m². {SEED_NOTE}"
                )
                details = {
                    "house": {
                        "plot_area": plot,
                        "floors": RNG.randint(1, 3),
                        "market_type": "secondary",
                        "finish": RNG.choice(["good", "high", "to_renovate"]),
                        "roof": RNG.choice(["gable", "hip", "flat"]),
                        "build_year": RNG.randint(1985, 2023),
                        "building_type": RNG.choice(["detached", "semi", "terrace"]),
                    }
                }
            else:
                area = round(RNG.uniform(400, 2500), 0)
                price = round(
                    area * RNG.uniform(180, 650) * (1.25 if city == "Warszawa" else 0.55),
                    -2,
                )
                title = f"Działka {int(area)} m² · {district}, {city}"
                desc = f"Działka budowlana w {district} ({city}). Media w drodze. {SEED_NOTE}"
                details = {
                    "plot": {
                        "plot_type": RNG.choice(["building", "agricultural", "recreational"]),
                        "shape": RNG.choice(["regular", "irregular"]),
                        "mpzp": RNG.choice(["tak", "nie"]),
                        "wz": RNG.choice(["tak", "nie", ""]),
                        "road_access": RNG.choice(["asphalt", "paved", "dirt"]),
                        "width": round(RNG.uniform(12, 40), 1),
                        "length": round(RNG.uniform(20, 80), 1),
                    }
                }
                tx = "sale"

            data = {
                "property_type": ptype,
                "transaction_type": tx,
                "status": RNG.choices(
                    ["active", "active", "active", "reserved", "draft"],
                    weights=[0.7, 0.1, 0.1, 0.05, 0.05],
                    k=1,
                )[0],
                "title": title,
                "description": desc,
                "area": area,
                "price": max(price, 1000),
                "currency": "PLN",
                "location": {
                    "city": city,
                    "district": district,
                    "street": street,
                    "building_number": RNG.choice(STREETS_NUM),
                    "coordinates": {
                        "type": "Point",
                        "coordinates": [lng, lat],
                    },
                    "show_exact_location": True,
                    "show_street": True,
                    "show_building_number": RNG.choice([True, False]),
                },
                **details,
            }
            prop = create_typed_property(
                owner=RNG.choice(sellers),
                agent=RNG.choice(agents),
                data=data,
            )
            out.append(prop)
        self.stdout.write(f"  + {n} ofert (WAW/BIA)")
        return out

    def _make_requirements(self, buyers: list[Client]) -> None:
        for b in buyers:
            city, (district, lng0, lat0, _) = _pick_city()
            lng, lat = _jitter(lng0, lat0)
            ptype = RNG.choice(["flat", "house", "flat", ""])
            if city == "Warszawa":
                max_p = Decimal(RNG.choice([550_000, 750_000, 850_000, 1_100_000, 1_400_000]))
            else:
                max_p = Decimal(RNG.choice([350_000, 450_000, 550_000, 700_000, 900_000]))
            min_p = max_p * Decimal("0.55")
            ClientRequirement.objects.update_or_create(
                client=b,
                defaults={
                    "property_type": ptype,
                    "min_price": min_p.quantize(Decimal("1")),
                    "max_price": max_p,
                    "min_area": Decimal(RNG.choice([35, 45, 55, 70])),
                    "max_area": Decimal(RNG.choice([75, 90, 110, 140])),
                    "search_point": Point(lng, lat, srid=4326),
                    "radius_km": RNG.choice([5, 8, 10, 15]),
                },
            )
        self.stdout.write(f"  + wymagania dla {len(buyers)} kupujących")

    def _make_activity(self, agents, buyers, props) -> None:
        """Dodaje zgłoszenia ze strony, oględziny w kalendarzu i zadania, żeby pulpit i kalendarz nie były puste."""
        active = [p for p in props if p.status == "active"] or props
        now = timezone.now().replace(minute=0, second=0, microsecond=0)
        for i in range(6):
            first, last = RNG.choice(FIRST), RNG.choice(LAST)
            Lead.objects.create(
                property=RNG.choice(active),
                name=f"{first} {last}",
                email=_email("lead", i + 1),
                phone=_phone(),
                message=RNG.choice(
                    [
                        "Dzień dobry, czy oferta jest nadal aktualna?",
                        "Chciałbym umówić się na oględziny w tym tygodniu.",
                        "Proszę o więcej informacji o stanie technicznym.",
                        "Czy cena jest do negocjacji?",
                    ]
                ),
                status=RNG.choice(["new", "new", "contacted", "qualified"]),
            )
        for i in range(8):
            agent = RNG.choice(agents)
            client = RNG.choice(buyers)
            prop = RNG.choice(active)
            start = now + timedelta(days=RNG.randint(-2, 9), hours=RNG.randint(8, 17) - now.hour)
            appt = Appointment.objects.create(
                agent=agent,
                client=client,
                property=prop,
                start_time=start,
                end_time=start + timedelta(hours=1),
                meeting_type="viewing",
                status="completed" if start < now else "scheduled",
            )
            PropertyViewing.objects.create(
                property=prop,
                client=client,
                agent=agent,
                viewing_date=start,
                status=appt.status,
                appointment=appt,
            )
        for title in ("Zadzwonić do klienta w sprawie oferty", "Przygotować umowę pośrednictwa", "Zrobić zdjęcia nowej oferty"):
            Task.objects.create(
                agent=RNG.choice(agents),
                client=RNG.choice(buyers),
                title=title,
                description=SEED_NOTE,
                due_date=now + timedelta(days=RNG.randint(1, 6)),
            )
        self.stdout.write("  + zgłoszenia, oględziny, zadania")
