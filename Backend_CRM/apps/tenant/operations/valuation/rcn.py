"""
Klient RCN (Rejestr Cen Nieruchomości) — WFS Geoportal.

Logika pochodzi ze skryptu analitycznego autora: pobiera transakcje z warstwy RCN
w kwadracie wokół punktu (BBOX w układzie PL-1992), uzupełnia brakujące adresy
odwrotnym geokodowaniem (ArcGIS), usuwa duplikaty i liczy statystyki zł/m².

Różnice względem skryptu:
  * każde zapytanie sieciowe ma limit czasu, a dopytywanie ArcGIS o adresy ma budżet
    (liczba zapytań i czas), żeby wycena nigdy nie "mieliła" w nieskończoność,
  * z próby usuwane są transakcje nierealne (symboliczne ceny, udziały, literówki):
    najpierw twarde granice wiarygodności, potem filtr statystyczny,
  * wybierane są najbardziej podobne transakcje do wycenianej oferty.
"""

from __future__ import annotations

import logging
import re
import time
from dataclasses import dataclass
from decimal import Decimal

import numpy as np
import pandas as pd
import requests
from bs4 import BeautifulSoup
from geopy.geocoders import ArcGIS
from pyproj import Transformer

logger = logging.getLogger(__name__)

RCN_WFS_URL = "https://mapy.geoportal.gov.pl/wss/service/rcn"
HEADERS = {"User-Agent": "Mozilla/5.0"}

NO_ADDRESS = "Nie ustalono adresu"

# Limity czasu (sekundy) i budżet odwrotnego geokodowania.
RCN_TIMEOUT = 40
CADASTRE_TIMEOUT = 8
GEOCODE_TIMEOUT = 5
GEOCODE_MAX_CALLS = 20
GEOCODE_BUDGET_SECONDS = 25

# CRM property_type -> warstwa RCN
PROP_TYPE_TO_RCN = {
    "flat": "lokale",
    "house": "budynki",
    "plot": "dzialki",
}

# Granice wiarygodności per warstwa RCN. Poza nimi to prawie na pewno nie jest zwykła
# transakcja rynkowa (np. 1 zł/m² = cena symboliczna, 460 000 zł/m² = błędny metraż).
PRICE_M2_LIMITS = {          # zł/m²
    "lokale": (2_000, 40_000),
    "budynki": (1_000, 40_000),
    # Goły grunt: po odfiltrowaniu zabudowy typowe ceny to dziesiątki–setki zł/m².
    # Górny próg odcina „działki”, które w praktyce są sprzedażą domu.
    "dzialki": (15, 2_000),
}
AREA_LIMITS = {              # m²
    "lokale": (15, 400),
    "budynki": (30, 1_000),
    "dzialki": (100, 500_000),
}
# Skąd brać powierzchnię. Dla domów wyłącznie powierzchnię użytkową budynku: gdy jej brak,
# zostałaby powierzchnia działki (w hektarach), a cena za „m² domu” byłaby absurdalna.
AREA_FIELDS = {
    "lokale": ["lok_pow_uzyt"],
    "budynki": ["bud_pow_uzyt"],
    "dzialki": ["dzi_pow_ewid", "nier_pow_gruntu"],
}
# Warstwa „budynki” zawiera też lokale sprzedane w budynkach (z powierzchnią całego bloku).
HOUSE_PROPERTY_KINDS = {"nieruchomoscBudynkowa", "nieruchomoscGruntowaZabudowana"}

# Wartości pola przeznaczenia oznaczające zwykłe nieruchomości mieszkalne.
# Reszta (garaże, lokale usługowe, magazyny) ma zupełnie inne ceny za m².
RESIDENTIAL_USE = {"lokale": "mieszkalna", "budynki": "mieszkalny"}
# Na warstwie działek wyceniamy wyłącznie grunt niezabudowany (nie domy / lokale).
VACANT_LAND_KIND = "nieruchomoscGruntowaNiezabudowana"

# Filtr statystyczny (płotki Tukeya na skali logarytmicznej) działa od tylu transakcji.
MIN_SAMPLE_FOR_STATS = 8
TUKEY_FENCE = 2.0
COMPARABLES_LIMIT = 10

# Wycena zależy głównie od NAJNOWSZYCH transakcji: waga spada o połowę co tyle lat.
RECENCY_HALF_LIFE_YEARS = 1.0
# Mniejszy lokal ma wyższą cenę za m². Elastyczność: cena_m2 ~ metraz^beta (beta < 0);
# domyślne wartości są łączone z oszacowaniem z próby, gdy ta jest wystarczająco duża.
DEFAULT_AREA_ELASTICITY = {"lokale": -0.15, "budynki": -0.10, "dzialki": -0.10}
AREA_ELASTICITY_RANGE = (-0.4, 0.0)
# Trend cen (log-zmiana rocznie) szacujemy tylko z dostatecznie dużej, rozciągniętej w czasie próby.
TREND_MIN_SAMPLE = 12
TREND_MIN_SPAN_YEARS = 1.0
TREND_RANGE = (-0.10, 0.25)
# Maks. korekta z tytułu różnicy metrażu (żeby jedna transakcja nie zdominowała wyniku).
AREA_ADJUST_RANGE = (0.75, 1.35)

# EPSG:4326 (GPS) <-> EPSG:2180 (PL-1992)
transformer_to_1992 = Transformer.from_crs("EPSG:4326", "EPSG:2180", always_xy=True)
transformer_to_gps = Transformer.from_crs("EPSG:2180", "EPSG:4326", always_xy=True)

geolocator = ArcGIS()


@dataclass
class RcnTransaction:
    price: float
    area: float
    price_m2: float
    date: str | None
    address: str | None
    floor: str | None
    rooms: int | None = None
    market: str | None = None
    distance_m: int | None = None


@dataclass
class RcnAnalysis:
    sample_size: int
    avg_m2: Decimal
    min_m2: Decimal
    max_m2: Decimal
    median_m2: Decimal
    transactions: list[RcnTransaction]
    rcn_layer: str
    radius_m: int
    removed_outliers: int = 0
    # Wycena po poprawkach (czas, metraż); avg_m2/median_m2 są już z nich liczone.
    trend_pct_year: float | None = None     # średnia zmiana cen zł/m² w skali roku, w %
    area_effect_pct: float | None = None    # o ile % zł/m² rośnie przy 2x mniejszym metrażu
    price_history: list[dict] | None = None  # mediana zł/m² w okresach (wykres słupkowy)
    scatter: list[tuple[float, float]] | None = None  # (rok jako ułamek, zł/m²)


def normalize_address(address):
    if not address or address == NO_ADDRESS or address == "Brak":
        return address

    normalized = re.sub(r"\s+\d+[A-Z]?(/\d+)?$", "", address)
    normalized = re.sub(
        r"^(ulica|ul\.|aleja|al\.|plac|pl\.)\s+", "", normalized, flags=re.IGNORECASE
    )
    return normalized.strip()


class AddressLookup:
    """
    Odwrotne geokodowanie (współrzędne -> adres) z pamięcią podręczną.
    Skrypt robił to bez limitu; tu liczba zapytań i łączny czas są ograniczone.
    """

    def __init__(
        self,
        max_calls: int = GEOCODE_MAX_CALLS,
        budget_seconds: float = GEOCODE_BUDGET_SECONDS,
    ):
        self.cache: dict[tuple[float, float], str] = {}
        self.calls = 0
        self.max_calls = max_calls
        self.deadline = time.monotonic() + budget_seconds

    def take_call(self) -> bool:
        """Czy można jeszcze wysłać zapytanie pomocnicze (liczy ArcGIS i kataster razem)."""
        if self.calls >= self.max_calls or time.monotonic() > self.deadline:
            return False
        self.calls += 1
        return True

    def clean_address(self, x_north, y_east):
        lon, lat = transformer_to_gps.transform(y_east, x_north)

        coord_key = (round(lat, 4), round(lon, 4))
        if coord_key in self.cache:
            return self.cache[coord_key]

        if not self.take_call():
            return NO_ADDRESS

        try:
            location = geolocator.reverse((lat, lon), timeout=GEOCODE_TIMEOUT)
            if location:
                parts = location.address.split(",")
                clean = (
                    f"{parts[0].strip()}, {parts[1].strip()}"
                    if len(parts) > 1
                    else parts[0]
                )
                self.cache[coord_key] = clean
                return clean
        except Exception:  # noqa: BLE001 — geokoder bywa niedostępny, adres nie jest krytyczny
            logger.info("Geokoder niedostępny, pomijam adres", exc_info=True)
        return NO_ADDRESS


def search_property_by_id(prop_id, lookup: AddressLookup):
    if not lookup.take_call():
        return None
    try:
        params = {
            "service": "WFS",
            "version": "1.1.0",
            "request": "GetFeature",
            "typeName": "ekadastr:kwadraty",
            "srsName": "EPSG:2180",
            "outputFormat": "text/xml; subtype=gml/3.1.1",
            "CQL_FILTER": f"id_dzialki='{prop_id}'",
        }
        res = requests.get(
            RCN_WFS_URL, params=params, headers=HEADERS, timeout=CADASTRE_TIMEOUT
        )
        soup = BeautifulSoup(res.content, "lxml-xml")
        geom = soup.find(lambda t: "pos" in t.name or "posList" in t.name)
        if geom:
            coords = geom.text.split()
            clean_adr = lookup.clean_address(float(coords[0]), float(coords[1]))
            return clean_adr if clean_adr != NO_ADDRESS else None
    except Exception:  # noqa: BLE001
        logger.info("Nie udało się ustalić adresu transakcji RCN", exc_info=True)
    return None


def _parse_rcn_address(raw_adr: str | None) -> str:
    if not raw_adr or "Brak" in raw_adr:
        return "Brak"
    return re.sub(r"(MSC:|UL:|NR_PORZ:)", "", raw_adr).replace(";", " ").strip() or "Brak"


def _needs_address(value: str | None) -> bool:
    return not value or value in (NO_ADDRESS, "Brak")


def enrich_addresses(df: pd.DataFrame, lookup: AddressLookup | None = None) -> pd.DataFrame:
    """
    Uzupełnia brakujące adresy tylko dla wybranych wierszy (np. comparables).
    Masowe geokodowanie całej próby szybko wyczerpuje budżet ArcGIS.
    """
    if df.empty:
        return df
    lookup = lookup or AddressLookup()
    df = df.copy()
    for idx, row in df.iterrows():
        if not _needs_address(row.get("adres")):
            continue
        adr = NO_ADDRESS
        if pd.notna(row.get("north")) and pd.notna(row.get("east")):
            adr = lookup.clean_address(float(row["north"]), float(row["east"]))
        if adr == NO_ADDRESS and row.get("id_dzialki"):
            geoportal_adr = search_property_by_id(row["id_dzialki"], lookup)
            if geoportal_adr:
                adr = geoportal_adr
        df.at[idx, "adres"] = adr
    return df


def fetch_rcn_analytical(prop_type, x1, y1, x2, y2, lookup: AddressLookup | None = None):
    """
    Transakcje RCN w BBOX jako DataFrame (cena, metraz, data, pietro, adres, cena_m2).

    Adresy z RCN są brane „jak są”; brakujące uzupełnia się później
    (`enrich_addresses`) tylko dla wybranych transakcji — nie dla całej próby.
    """
    del lookup  # zachowane w sygnaturze dla kompatybilności wywołań
    params = {
        "service": "WFS",
        "version": "1.1.0",
        "request": "GetFeature",
        "typeName": prop_type,
        "srsName": "EPSG:2180",
        "outputFormat": "text/xml; subtype=gml/3.1.1",
        "BBOX": f"{y1},{x1},{y2},{x2}",
    }

    res = requests.get(RCN_WFS_URL, params=params, headers=HEADERS, timeout=RCN_TIMEOUT)
    res.raise_for_status()
    soup = BeautifulSoup(res.content, "lxml-xml")
    features = soup.find_all(lambda t: t.name and t.name.endswith(prop_type))

    data = []
    for f in features:

        def find_val(names):
            # Geoportal zwraca nazwy pól wielkimi literami (TRAN_CENA_BRUTTO),
            # więc porównujemy bez względu na wielkość liter.
            for name in names:
                tag = f.find(lambda t: t.name and t.name.lower().endswith(name))
                if tag and tag.text.strip():
                    return tag.text.strip()
            return None

        geom = f.find(lambda t: "pos" in t.name or "posList" in t.name)
        coords = geom.text.split() if geom else None

        pietro_label = "N/A"
        if prop_type == "lokale":
            raw_p = find_val(["lok_nr_kond"])
            if raw_p == "-1":
                continue
            pietro_label = "Parter" if raw_p in [None, "0"] else raw_p

        id_dzialki = find_val(["nier_id_dzialki", "dzi_id_dzialki"])
        rooms_raw = find_val(["lok_liczba_izb"])

        data.append(
            {
                "cena": find_val(["tran_cena_brutto", "nier_cena_brutto", "dzi_cena_brutto"]),
                "metraz": find_val(AREA_FIELDS.get(prop_type, AREA_FIELDS["lokale"])),
                "data": find_val(["dok_data"]),
                "pietro": pietro_label,
                "adres": _parse_rcn_address(find_val(["lok_adres", "bud_adres", "dzi_adres"])),
                "id_dzialki": id_dzialki,
                "pokoje": rooms_raw,
                "funkcja": find_val(["lok_funkcja", "bud_rodzaj"]),
                "nier_rodzaj": find_val(["nier_rodzaj"]),
                "udzial": find_val(["nier_udzial"]),
                "dzialka": find_val(["nier_pow_gruntu", "dzi_pow_ewid"]),
                "rynek": find_val(["tran_rodzaj_rynku"]),
                "north": float(coords[0]) if coords else None,
                "east": float(coords[1]) if coords else None,
            }
        )

    df = pd.DataFrame(data)
    if not df.empty:
        df["cena"] = pd.to_numeric(df["cena"], errors="coerce")
        df["metraz"] = pd.to_numeric(df["metraz"], errors="coerce")
        df["pokoje"] = pd.to_numeric(df["pokoje"], errors="coerce")
        # Powierzchnia działki w RCN jest w hektarach; trzymamy ją w m².
        df["dzialka"] = pd.to_numeric(df["dzialka"], errors="coerce") * 10_000
        # Domy bywają sprzedane bez powierzchni użytkowej budynku (głównie małe miejscowości):
        # zostają z samą ceną i działką, a wycena je i tak pomija (brak ceny za m²).
        keep_unmeasured = prop_type == "budynki"
        df = df.dropna(subset=["cena"] if keep_unmeasured else ["cena", "metraz"])
        # Warstwa „dzialki”: DZI_POW_EWID / NIER_POW_GRUNTU są w hektarach
        # (np. 0.12 ha), a wycena i limity wiarygodności operują na m².
        if prop_type == "dzialki":
            df["metraz"] = df["metraz"] * 10_000
        if prop_type == "lokale":
            df = df[df["metraz"] > 15]
        df = df[(df["metraz"] > 0) | (keep_unmeasured & df["metraz"].isna())]
        df["cena_m2"] = (df["cena"] / df["metraz"]).round(2)
        df = df.sort_values("data", ascending=False)
        df["adres_norm"] = df["adres"].apply(normalize_address)
        df = df.drop_duplicates(
            subset=["adres_norm", "metraz", "cena", "dzialka"], keep="first"
        )
        df = df.drop(columns=["adres_norm"])

    return df


def _is_full_share(value) -> bool:
    """Udział 1/1 (albo brak oznaczenia) — odrzucamy ułamki typu 2/27 zawyżające zł/m²."""
    if value is None or (isinstance(value, float) and np.isnan(value)):
        return True
    text = str(value).strip()
    return text == "" or text in {"1/1", "1"}


def remove_outliers(df: pd.DataFrame, rcn_layer: str) -> tuple[pd.DataFrame, int]:
    """
    Usuwa nierealne transakcje i zwraca (oczyszczona próba, liczba odrzuconych).

    0. Przeznaczenie: lokale i budynki tylko mieszkalne (bez garaży i usług);
       działki — wyłącznie grunt niezabudowany (bez sprzedaży domu „przy okazji”).
    1. Pełny udział własności (bez ułamków zawyżających cenę za m² gruntu).
    2. Granice wiarygodności: cena zł/m² i metraż muszą mieścić się w sensownym
       zakresie dla danej warstwy (odrzuca ceny symboliczne i błędne metraże).
    3. Filtr statystyczny: przy próbie >= MIN_SAMPLE_FOR_STATS odrzuca wartości
       bardzo odległe od reszty (płotki Tukeya liczone na logarytmie ceny, bo ceny
       rozkładają się wykładniczo, a nie liniowo).
    """
    before = len(df)
    if df.empty:
        return df, 0

    residential = RESIDENTIAL_USE.get(rcn_layer)
    if residential and "funkcja" in df:
        only_residential = df[df["funkcja"] == residential]
        if not only_residential.empty:  # brak oznaczeń w danych -> nie odrzucamy wszystkiego
            df = only_residential

    if rcn_layer == "budynki" and "nier_rodzaj" in df.columns:
        df = df[df["nier_rodzaj"].isin(HOUSE_PROPERTY_KINDS)]

    if rcn_layer == "dzialki" and "nier_rodzaj" in df.columns:
        vacant = df[df["nier_rodzaj"] == VACANT_LAND_KIND]
        if not vacant.empty:
            df = vacant

    if "udzial" in df.columns:
        full_share = df[df["udzial"].map(_is_full_share)]
        if not full_share.empty:
            df = full_share

    price_lo, price_hi = PRICE_M2_LIMITS.get(rcn_layer, (1, 1_000_000))
    area_lo, area_hi = AREA_LIMITS.get(rcn_layer, (1, 10_000_000))
    df = df[df["cena_m2"].between(price_lo, price_hi) & df["metraz"].between(area_lo, area_hi)]

    if len(df) >= MIN_SAMPLE_FOR_STATS:
        logs = np.log10(df["cena_m2"])
        q1, q3 = logs.quantile(0.25), logs.quantile(0.75)
        spread = q3 - q1
        df = df[logs.between(q1 - TUKEY_FENCE * spread, q3 + TUKEY_FENCE * spread)]

    return df, before - len(df)


def _weighted_quantile(values: np.ndarray, weights: np.ndarray, q: float) -> float:
    order = np.argsort(values)
    v, w = values[order], weights[order]
    cum = np.cumsum(w) - 0.5 * w
    cum /= w.sum()
    return float(np.interp(q, cum, v))


def _age_years(df: pd.DataFrame) -> pd.Series:
    dates = pd.to_datetime(df["data"], errors="coerce")
    age = (pd.Timestamp.now() - dates).dt.days / 365.25
    return age.clip(lower=0).fillna(age.median() if age.notna().any() else 0)


def _market_model(
    df: pd.DataFrame, rcn_layer: str, target_area: float | None
) -> tuple[pd.Series, pd.Series, float, float]:
    """
    Sprowadza każdą transakcję do „dzisiejszej ceny za m² dla metrażu oferty”.

    Zwraca (cena skorygowana, waga, trend roczny [log], elastyczność metrażu).
    Waga rośnie dla świeżych transakcji (główny wyznacznik), a metraż jest tylko
    łagodnym dodatkiem: różnica 10-20 m² nie wyklucza transakcji, bo jej wpływ na
    cenę za m² jest korygowany modelem (mniejszy lokal = wyższa cena za m²).
    """
    age = _age_years(df)
    price_m2 = df["cena_m2"].astype(float)
    area = df["metraz"].astype(float)
    y = np.log(price_m2.to_numpy())
    ref_area = float(target_area) if target_area else float(area.median())
    x_area = np.log(area.to_numpy() / ref_area)

    default_beta = DEFAULT_AREA_ELASTICITY.get(rcn_layer, -0.1)
    beta, trend = default_beta, 0.0
    span = float(age.max() - age.min()) if len(age) else 0.0
    if len(df) >= TREND_MIN_SAMPLE and span >= TREND_MIN_SPAN_YEARS:
        # log(cena_m2) = a + trend * (-wiek) + beta * log(metraz / metraż oferty)
        X = np.column_stack([np.ones(len(df)), -age.to_numpy(), x_area])
        try:
            coef, *_ = np.linalg.lstsq(X, y, rcond=None)
            trend = float(np.clip(coef[1], *TREND_RANGE))
            fitted_beta = float(np.clip(coef[2], *AREA_ELASTICITY_RANGE))
            beta = 0.5 * fitted_beta + 0.5 * default_beta  # ostrożnie: pół na pół z wartością domyślną
        except np.linalg.LinAlgError:
            pass

    adjust = np.exp(trend * age.to_numpy())  # starsze ceny „podciągamy” do dzisiaj
    gap = np.abs(area.to_numpy() / ref_area - 1)
    if target_area:
        factor = np.clip(
            (float(target_area) / area.to_numpy()) ** beta, *AREA_ADJUST_RANGE
        )
        adjust = adjust * factor
    adjusted = pd.Series(price_m2.to_numpy() * adjust, index=df.index)

    recency = 0.5 ** (age.to_numpy() / RECENCY_HALF_LIFE_YEARS)
    similarity = 0.6 + 0.4 * np.exp(-((gap / 0.5) ** 2))  # metraż: waga 0,6-1,0
    weight = pd.Series(recency * similarity, index=df.index)
    return adjusted, weight, trend, beta


def _price_history(df: pd.DataFrame) -> list[dict]:
    """Mediana zł/m² w kolejnych okresach (lata, a przy krótkiej historii półrocza)."""
    dates = pd.to_datetime(df["data"], errors="coerce")
    ok = dates.notna()
    if ok.sum() < 4:
        return []
    d, p = dates[ok], df.loc[ok, "cena_m2"].astype(float)
    span_years = (d.max() - d.min()).days / 365.25
    if span_years >= 3:
        keys = d.dt.year.astype(str)
    else:
        keys = d.dt.year.astype(str) + " H" + ((d.dt.month - 1) // 6 + 1).astype(str)
    out = []
    for key, grp in p.groupby(keys):
        if len(grp) >= 2:
            out.append({"period": key, "median": round(float(grp.median())), "count": int(len(grp))})
    return sorted(out, key=lambda r: r["period"])


def _pick_similar(
    df: pd.DataFrame,
    *,
    target_area: float | None,
    x_north: float,
    y_east: float,
    radius_m: int,
    limit: int = COMPARABLES_LIMIT,
) -> pd.DataFrame:
    """
    Wybiera transakcje najbardziej podobne do oferty: przede wszystkim najnowsze,
    potem najbliższe, a metraż ma niewielką wagę. Bez metrażu — po prostu najnowsze.
    """
    df = df.copy()
    has_coords = df["north"].notna() & df["east"].notna()
    df["dystans_m"] = np.where(
        has_coords,
        np.hypot(df["north"] - x_north, df["east"] - y_east),
        np.nan,
    )
    if target_area and target_area > 0:
        area_gap = (df["metraz"] - target_area).abs() / target_area
        distance = df["dystans_m"].fillna(radius_m) / max(radius_m, 1)
        age_years = (
            (pd.Timestamp.now() - pd.to_datetime(df["data"], errors="coerce")).dt.days / 365
        ).fillna(5)
        # Najważniejsza jest świeżość (0,4 za każdy rok), potem odległość; różnica metrażu
        # waży niewiele (10-20 m² to ~0,05), bo cenę za m² i tak korygujemy modelem.
        df["podobienstwo"] = 0.4 * age_years + 0.5 * distance + 0.3 * area_gap
        df = df.sort_values(["podobienstwo", "data"], ascending=[True, False])
    else:
        df = df.sort_values("data", ascending=False)
    return df.head(limit)


def _to_transaction(row) -> RcnTransaction:
    def text(value):
        return value if isinstance(value, str) else None

    return RcnTransaction(
        price=float(row.cena),
        area=float(row.metraz),
        price_m2=float(row.cena_m2),
        date=text(row.data),
        address=text(row.adres),
        floor=text(row.pietro),
        rooms=int(row.pokoje) if pd.notna(row.pokoje) else None,
        market=text(row.rynek),
        distance_m=int(round(row.dystans_m)) if pd.notna(row.dystans_m) else None,
    )


def _analysis_from_frame(
    df: pd.DataFrame,
    rcn_layer: str,
    radius_m: int,
    *,
    target_area: float | None,
    x_north: float,
    y_east: float,
) -> RcnAnalysis | None:
    df, removed = remove_outliers(df, rcn_layer)
    if df.empty:
        return None

    def money(value) -> Decimal:
        return Decimal(str(round(float(value), 2)))

    prices = df["cena_m2"]
    adjusted, weight, trend, beta = _market_model(df, rcn_layer, target_area)
    w = weight.to_numpy()
    vals = adjusted.to_numpy()
    avg = float(np.average(vals, weights=w))
    median = _weighted_quantile(vals, w, 0.5)

    similar = _pick_similar(
        df, target_area=target_area, x_north=x_north, y_east=y_east, radius_m=radius_m
    )
    similar = enrich_addresses(similar)

    dates = pd.to_datetime(df["data"], errors="coerce")
    scatter = [
        (round(d.year + (d.dayofyear - 1) / 365.25, 3), float(p))
        for d, p in zip(dates, prices)
        if pd.notna(d)
    ][:400]
    return RcnAnalysis(
        sample_size=int(len(df)),
        avg_m2=money(avg),
        min_m2=money(prices.min()),
        max_m2=money(prices.max()),
        median_m2=money(median),
        transactions=[_to_transaction(row) for row in similar.itertuples()],
        rcn_layer=rcn_layer,
        radius_m=radius_m,
        removed_outliers=removed,
        trend_pct_year=round((float(np.exp(trend)) - 1) * 100, 1) if trend else None,
        area_effect_pct=round((2 ** (-beta) - 1) * 100) if beta else None,
        price_history=_price_history(df),
        scatter=scatter,
    )


# Gdy w domyślnym promieniu brakuje sensownej próby — kolejno szersze okręgi
# (ważne na terenach podmiejskich / dla działek, gdzie transakcje są rzadkie).
RADIUS_EXPAND_FACTORS = (1, 2, 4, 8)
MIN_SAMPLE_TARGET = 5


def analyze_around_point(
    lon: float,
    lat: float,
    *,
    property_type: str = "flat",
    radius_m: int = 150,
    area_m2: float | None = None,
) -> RcnAnalysis | None:
    """
    Analiza transakcji w promieniu `radius_m` wokół punktu GPS (np. pinu oferty).
    `area_m2` (metraż wycenianej oferty) służy do wyboru podobnych transakcji.
    Przy zbyt małej próbie automatycznie poszerza promień (do 8×).
    """
    rcn_layer = PROP_TYPE_TO_RCN.get(property_type, "lokale")
    y_east, x_north = transformer_to_1992.transform(lon, lat)

    best: RcnAnalysis | None = None
    for factor in RADIUS_EXPAND_FACTORS:
        radius = int(radius_m * factor)
        x1, y1 = x_north - radius, y_east - radius
        x2, y2 = x_north + radius, y_east + radius
        df = fetch_rcn_analytical(rcn_layer, x1, y1, x2, y2)
        analysis = _analysis_from_frame(
            df,
            rcn_layer,
            radius,
            target_area=area_m2,
            x_north=x_north,
            y_east=y_east,
        )
        if analysis is None:
            continue
        best = analysis
        if analysis.sample_size >= MIN_SAMPLE_TARGET:
            break
    return best


def analyze_address(
    city: str,
    street: str,
    house_number: str,
    radius_m: int,
    *,
    property_type: str = "flat",
    area_m2: float | None = None,
) -> RcnAnalysis | None:
    """Jak w skrypcie: geokoduje adres (ArcGIS), potem analizuje transakcje wokół niego."""
    full_address = f"{street} {house_number}, {city}".strip(" ,")
    location = geolocator.geocode(full_address, timeout=GEOCODE_TIMEOUT)
    if location is None:
        return None
    return analyze_around_point(
        location.longitude,
        location.latitude,
        property_type=property_type,
        radius_m=radius_m,
        area_m2=area_m2,
    )


def default_radius_for_type(property_type: str) -> int:
    # Działki: szerszy start — transakcje gruntów są rzadsze niż lokale w mieście.
    return {"flat": 250, "house": 400, "plot": 1000}.get(property_type, 300)


MAP_TRANSACTIONS_LIMIT = 500


HOUSE_PRICE_RANGE = (30_000, 20_000_000)
# Dom z działką większą niż 5 ha to gospodarstwo albo grunt z budynkiem, nie zwykły dom.
HOUSE_MAX_PLOT_M2 = 50_000


def _unmeasured_houses(df: pd.DataFrame) -> pd.DataFrame:
    """Domy bez powierzchni użytkowej: tylko mieszkalne, pełny udział, sensowna cena."""
    if df.empty:
        return df
    df = df[df["funkcja"] == RESIDENTIAL_USE["budynki"]]
    df = df[df["nier_rodzaj"].isin(HOUSE_PROPERTY_KINDS)]
    df = df[df["udzial"].map(_is_full_share)]
    lo, hi = HOUSE_PRICE_RANGE
    df = df[df["cena"].between(lo, hi)]
    return df[df["dzialka"].isna() | (df["dzialka"] <= HOUSE_MAX_PLOT_M2)]


def list_transactions(
    lon: float,
    lat: float,
    *,
    property_type: str = "flat",
    radius_m: int = 500,
) -> dict:
    """
    Surowa lista transakcji RCN w promieniu wokół punktu (narzędzie „Ceny transakcyjne”).

    Te same filtry wiarygodności co przy wycenie (`remove_outliers`), ale bez modelu cen:
    zwraca pojedyncze transakcje ze współrzędnymi GPS, od najnowszej.
    """
    rcn_layer = PROP_TYPE_TO_RCN.get(property_type, "lokale")
    y_east, x_north = transformer_to_1992.transform(lon, lat)
    df = fetch_rcn_analytical(
        rcn_layer, x_north - radius_m, y_east - radius_m, x_north + radius_m, y_east + radius_m
    )
    unmeasured = pd.DataFrame()
    if rcn_layer == "budynki" and not df.empty:
        unmeasured = _unmeasured_houses(df[df["metraz"].isna()])
        df = df[df["metraz"].notna()]
    df, removed = remove_outliers(df, rcn_layer)
    if not unmeasured.empty:
        df = pd.concat([df, unmeasured], ignore_index=True)
    rows: list[dict] = []
    if not df.empty:
        df = df.copy()
        df["dystans_m"] = np.hypot(df["north"] - x_north, df["east"] - y_east)
        df = df[df["dystans_m"].isna() | (df["dystans_m"] <= radius_m * 1.05)]
        df = df.sort_values("data", ascending=False).head(MAP_TRANSACTIONS_LIMIT)

        def text(value):
            return value if isinstance(value, str) and value else None

        def number(value):
            return float(value) if pd.notna(value) else None

        for row in df.itertuples():
            point = None
            if pd.notna(row.north) and pd.notna(row.east):
                p_lon, p_lat = transformer_to_gps.transform(row.east, row.north)
                point = {"lat": round(p_lat, 6), "lng": round(p_lon, 6)}
            floor = text(row.pietro)
            rows.append(
                {
                    "date": text(row.data),
                    "address": None if _needs_address(text(row.adres)) else text(row.adres),
                    "price": float(row.cena),
                    "area": number(row.metraz),
                    "plot_area": number(row.dzialka),
                    "price_m2": number(row.cena_m2),
                    "floor": None if floor in (None, "N/A") else floor,
                    "rooms": int(row.pokoje) if pd.notna(row.pokoje) else None,
                    "market": text(row.rynek),
                    "distance_m": int(round(row.dystans_m)) if pd.notna(row.dystans_m) else None,
                    "position": point,
                }
            )
    prices = [r["price_m2"] for r in rows if r["price_m2"] is not None]
    return {
        "layer": rcn_layer,
        "radius_m": radius_m,
        "count": len(rows),
        "removed_outliers": removed,
        "median_m2": round(float(np.median(prices)), 2) if prices else None,
        "results": rows,
    }
