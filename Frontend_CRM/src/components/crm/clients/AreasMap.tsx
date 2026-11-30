"use client";

/** Mapa Leaflet z kilkoma obszarami wyszukiwania klienta: klik dodaje punkt z promieniem */

import { useEffect, useRef, useState } from "react";
import { MapClickLock } from "@/components/ui/MapClickLock";

export type RequirementArea = {
  lat: number;
  lng: number;
  radius_km: number;
  label: string;
};

type AreasMapProps = {
  areas: RequirementArea[];
  selected: number | null;
  onAdd: (coords: { lat: number; lng: number }) => void;
  onSelect: (index: number) => void;
  disabled?: boolean;
};

const POLAND: [number, number] = [52.069, 19.48];

export function AreasMap({
  areas,
  selected,
  onAdd,
  onSelect,
  disabled = false,
}: AreasMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const onAddRef = useRef(onAdd);
  const onSelectRef = useRef(onSelect);
  const disabledRef = useRef(disabled);
  const fittedRef = useRef(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    onAddRef.current = onAdd;
    onSelectRef.current = onSelect;
    disabledRef.current = disabled;
  }, [onAdd, onSelect, disabled]);

  useEffect(() => {
    let cancelled = false;
    let map: import("leaflet").Map | null = null;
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
        if (disabledRef.current) return;
        onAddRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
      });
      mapRef.current = map;
      setReady(true);
      requestAnimationFrame(() => map?.invalidateSize());
      // mapa bywa tworzona w ukrytej zakładce albo w trakcie animacji, więc przy każdej zmianie rozmiaru przeliczamy kafelki (inaczej zostają szare)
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
    };
  }, []);

  // rysujemy punkty i okręgi
  useEffect(() => {
    const L = leafletRef.current;
    const layer = layerRef.current;
    const map = mapRef.current;
    if (!L || !layer || !map || !ready) return;
    layer.clearLayers();
    const bounds = L.latLngBounds([]);
    areas.forEach((area, index) => {
      const active = index === selected;
      const circle = L.circle([area.lat, area.lng], {
        radius: area.radius_km * 1000,
        color: "#0c1f1a",
        weight: active ? 2.5 : 1.5,
        dashArray: active ? undefined : "4 4",
        fillOpacity: active ? 0.12 : 0.05,
      }).addTo(layer);
      const pin = L.marker([area.lat, area.lng], {
        icon: L.divIcon({
          className: "",
          html: `<span style="display:flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:999px;background:${active ? "#0c1f1a" : "#fff"};color:${active ? "#fff" : "#0c1f1a"};border:2px solid #0c1f1a;font:600 11px system-ui;box-shadow:0 2px 6px rgba(0,0,0,.35)">${index + 1}</span>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        }),
      }).addTo(layer);
      pin.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectRef.current(index);
      });
      bounds.extend(circle.getBounds());
    });
    // przybliżamy mapę do obszarów tylko raz (przy wczytaniu), potem steruje nią użytkownik
    if (areas.length > 0 && !fittedRef.current && bounds.isValid()) {
      fittedRef.current = true;
      map.fitBounds(bounds, { padding: [24, 24], maxZoom: 12 });
    }
  }, [areas, selected, ready]);

  return (
    <div className="overflow-hidden rounded-agency border border-primary/15">
      <MapClickLock hint="Kliknij, aby użyć mapy">
        <div ref={containerRef} className="h-72 w-full bg-primary/[0.03]" />
      </MapClickLock>
      <p className="border-t border-primary/10 bg-background px-3 py-2 text-xs text-foreground/55">
        Kliknij mapę, aby dodać obszar (możesz kilka). Kliknij numer punktu, aby
        go zaznaczyć, i ustaw promień suwakiem.
      </p>
    </div>
  );
}
