"use client";

/** Mapa Leaflet dla narzędzia "Ceny transakcyjne": klik ustawia punkt wyszukiwania, a okrąg pokazuje promień */

import { useEffect, useRef, useState } from "react";
import { MapClickLock } from "@/components/ui/MapClickLock";
import type { CrmTransaction } from "@/lib/crm/transactions";

type Coords = { lat: number; lng: number };

type TransactionsMapProps = {
  center: Coords | null;
  radius: number;
  rows: CrmTransaction[];
  selected: CrmTransaction | null;
  onPick: (coords: Coords) => void;
  onSelect: (row: CrmTransaction | null) => void;
  className?: string;
};

const POLAND: [number, number] = [52.069, 19.48];

/** Kolor od zielonego (tanio) do czerwonego (drogo) w zakresie widocznej próby */
function colorFor(value: number, lo: number, hi: number): string {
  const t = hi > lo ? Math.min(1, Math.max(0, (value - lo) / (hi - lo))) : 0.5;
  return `hsl(${Math.round(140 - 140 * t)} 70% 42%)`;
}

export function TransactionsMap({
  center,
  radius,
  rows,
  selected,
  onPick,
  onSelect,
  className = "",
}: TransactionsMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const circleRef = useRef<import("leaflet").Circle | null>(null);
  const pinRef = useRef<import("leaflet").Marker | null>(null);
  const lastCenterRef = useRef("");
  const markersRef = useRef(
    new Map<CrmTransaction, import("leaflet").CircleMarker>(),
  );
  const onPickRef = useRef(onPick);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    onPickRef.current = onPick;
    onSelectRef.current = onSelect;
  }, [onPick, onSelect]);

  useEffect(() => {
    let cancelled = false;
    let map: import("leaflet").Map | null = null;
    const markers = markersRef.current;

    let observer: ResizeObserver | null = null;

    async function init() {
      const el = containerRef.current;
      if (!el) return;
      const L = await import("leaflet");
      await import("leaflet/dist/leaflet.css");
      if (cancelled || !containerRef.current) return;
      leafletRef.current = L;

      map = L.map(el, { scrollWheelZoom: true }).setView(POLAND, 6);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap",
        maxZoom: 19,
      }).addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      map.on("click", (e: import("leaflet").LeafletMouseEvent) => {
        onPickRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
      });
      mapRef.current = map;
      setReady(true);
      requestAnimationFrame(() => map?.invalidateSize());
      // przy zmianie rozmiaru (ukryta zakładka, animacja) przeliczamy kafelki, inaczej zostają szare
      observer = new ResizeObserver(() => map?.invalidateSize());
      observer.observe(el);
    }

    void init();
    return () => {
      cancelled = true;
      observer?.disconnect();
      map?.remove();
      mapRef.current = null;
      layerRef.current = null;
      circleRef.current = null;
      pinRef.current = null;
      markers.clear();
    };
  }, []);

  // punkt wyszukiwania i okrąg promienia
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L || !ready) return;
    if (!center) return;
    const latlng: [number, number] = [center.lat, center.lng];
    if (pinRef.current) {
      pinRef.current.setLatLng(latlng);
    } else {
      const icon = L.divIcon({
        className: "",
        html: `<span style="display:block;width:16px;height:16px;border-radius:999px;background:#0c1f1a;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)"></span>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      pinRef.current = L.marker(latlng, { icon, interactive: false }).addTo(map);
    }
    if (circleRef.current) {
      circleRef.current.setLatLng(latlng).setRadius(radius);
    } else {
      circleRef.current = L.circle(latlng, {
        radius,
        color: "#0c1f1a",
        weight: 1.5,
        dashArray: "4 4",
        fillOpacity: 0.04,
        interactive: false,
      }).addTo(map);
    }
    // przybliżamy mapę tylko przy nowym punkcie albo gdy okrąg wychodzi poza widok (suwak nie szarpie mapą)
    const bounds = circleRef.current.getBounds();
    const moved = lastCenterRef.current !== `${center.lat},${center.lng}`;
    lastCenterRef.current = `${center.lat},${center.lng}`;
    if (moved || !map.getBounds().contains(bounds)) {
      map.fitBounds(bounds, { padding: [24, 24], animate: true, duration: 0.4 });
    }
  }, [center?.lat, center?.lng, radius, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // znaczniki transakcji
  useEffect(() => {
    const L = leafletRef.current;
    const layer = layerRef.current;
    if (!L || !layer || !ready) return;
    layer.clearLayers();
    markersRef.current.clear();
    const located = rows.filter((r) => r.position);
    // gdy część transakcji nie ma ceny za m² (domy bez metrażu), kolorujemy po cenie
    const byM2 = located.every((r) => r.price_m2 != null);
    const metric = (r: CrmTransaction) => (byM2 ? r.price_m2! : r.price);
    const values = located.map(metric).sort((a, b) => a - b);
    const lo = values[Math.floor(values.length * 0.05)] ?? 0;
    const hi = values[Math.ceil(values.length * 0.95) - 1] ?? 0;
    for (const row of located) {
      const marker = L.circleMarker([row.position!.lat, row.position!.lng], {
        radius: 7,
        color: "#fff",
        weight: 1.5,
        fillColor: colorFor(metric(row), lo, hi),
        fillOpacity: 0.9,
      });
      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectRef.current(row);
      });
      marker.addTo(layer);
      markersRef.current.set(row, marker);
    }
  }, [rows, ready]);

  // wyróżnienie zaznaczonej transakcji
  useEffect(() => {
    markersRef.current.forEach((marker, row) => {
      const active = row === selected;
      marker.setStyle({
        radius: active ? 11 : 7,
        weight: active ? 3 : 1.5,
        color: active ? "#0c1f1a" : "#fff",
      });
      if (active) marker.bringToFront();
    });
    if (selected?.position && mapRef.current) {
      const map = mapRef.current;
      if (!map.getBounds().contains([selected.position.lat, selected.position.lng])) {
        map.panTo([selected.position.lat, selected.position.lng]);
      }
    }
  }, [selected]);

  return (
    <div
      className={[
        "overflow-hidden rounded-agency border border-primary/15",
        className,
      ].join(" ")}
    >
      <MapClickLock hint="Kliknij, aby użyć mapy">
        <div ref={containerRef} className="h-[26rem] w-full bg-primary/[0.03]" />
      </MapClickLock>
      <p className="border-t border-primary/10 bg-background px-3 py-2 text-xs text-foreground/55">
        Kliknij mapę lub wpisz adres, aby sprawdzić ceny transakcyjne w okolicy.
        Kolor punktu: zielony — taniej, czerwony — drożej.
      </p>
    </div>
  );
}
