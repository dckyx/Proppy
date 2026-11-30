"use client";

/** Mapa Leaflet, klik ustawia współrzędne pinezki oferty */

import { useEffect, useRef, useState } from "react";
import { MapClickLock } from "@/components/ui/MapClickLock";

type Coords = { lat: number; lng: number };

type LocationPinPickerProps = {
  value: Coords | null;
  onChange: (coords: Coords) => void;
  className?: string;
};

const POLAND: [number, number] = [52.069, 19.48];

export function LocationPinPicker({
  value,
  onChange,
  className = "",
}: LocationPinPickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const markerRef = useRef<import("leaflet").Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const [ready, setReady] = useState(false);

  // ref zmieniamy w efekcie (nie podczas rysowania), żeby zawsze wołać aktualną funkcję
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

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

      const start: [number, number] = value ? [value.lat, value.lng] : POLAND;

      map = L.map(el, { scrollWheelZoom: true }).setView(start, value ? 14 : 6);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap",
        maxZoom: 19,
      }).addTo(map);

      const icon = L.divIcon({
        className: "",
        html: `<span style="display:block;width:16px;height:16px;border-radius:999px;background:#0c1f1a;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)"></span>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });

      if (value) {
        markerRef.current = L.marker([value.lat, value.lng], { icon }).addTo(
          map,
        );
      }

      map.on("click", (e: import("leaflet").LeafletMouseEvent) => {
        const { lat, lng } = e.latlng;
        if (markerRef.current) {
          markerRef.current.setLatLng([lat, lng]);
        } else if (map) {
          markerRef.current = L.marker([lat, lng], { icon }).addTo(map);
        }
        onChangeRef.current({ lat, lng });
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
      markerRef.current = null;
    };
    // mapa tworzy się raz, a pinezkę synchronizujemy w osobnym efekcie poniżej
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !value || !ready) return;
    const { lat, lng } = value;
    const current = markerRef.current?.getLatLng();
    // klik na mapie już przesunął pinezkę, więc nie powtarzamy flyTo
    const alreadyThere =
      current != null &&
      Math.abs(current.lat - lat) < 1e-7 &&
      Math.abs(current.lng - lng) < 1e-7;
    void import("leaflet").then((L) => {
      if (markerRef.current) {
        markerRef.current.setLatLng([lat, lng]);
      } else {
        const icon = L.divIcon({
          className: "",
          html: `<span style="display:block;width:16px;height:16px;border-radius:999px;background:#0c1f1a;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)"></span>`,
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        });
        markerRef.current = L.marker([lat, lng], { icon }).addTo(map);
      }
      if (alreadyThere) return;
      const zoom = Math.max(map.getZoom(), 16);
      map.flyTo([lat, lng], zoom, { duration: 0.55 });
    });
  }, [value?.lat, value?.lng, ready]);

  return (
    <div
      className={[
        "overflow-hidden rounded-agency border border-primary/15",
        className,
      ].join(" ")}
    >
      <MapClickLock hint="Kliknij, aby użyć mapy">
        <div ref={containerRef} className="h-64 w-full bg-primary/[0.03]" />
      </MapClickLock>
      <p className="border-t border-primary/10 bg-background px-3 py-2 text-xs text-foreground/55">
        Kliknij mapę lub wybierz adres z podpowiedzi
        {value ? ` · ${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}` : ""}
      </p>
    </div>
  );
}
