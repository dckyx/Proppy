/** Mapa Leaflet: znaczniki ofert, zaznaczanie obszaru i dymki */
"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { translate, type Locale } from "@/lib/i18n";
import {
  AREA_FILL,
  EASE,
  MapPoint,
  POLAND_CENTER,
  centerIcon,
  ensurePopupStyles,
  popupHtml,
  propertyIcon,
} from "./map-helpers";

type MapCanvasProps = {
  points: MapPoint[];
  center: { lat: number; lng: number } | null;
  radiusKm: number;
  fitToken: string;
  onPick: (lat: number, lng: number) => void;
  locale: Locale;
};

export function MapCanvas({
  points,
  center,
  radiusKm,
  fitToken,
  onPick,
  locale,
}: MapCanvasProps) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const circleRef = useRef<import("leaflet").Circle | null>(null);
  const markerRef = useRef<import("leaflet").Marker | null>(null);
  const pinsRef = useRef<import("leaflet").LayerGroup | null>(null);

  const initial = useRef({ points, center, radiusKm });
  const onPickRef = useRef(onPick);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;

    async function init() {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      ensurePopupStyles();

      const el = elRef.current;
      if (cancelled || !el || mapRef.current) return;

      leafletRef.current = L;
      const start = initial.current;
      const at = start.center;
      const position: [number, number] = at ? [at.lat, at.lng] : POLAND_CENTER;

      const map = L.map(el, { center: position, zoom: at ? 11 : 6 });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap",
        maxZoom: 19,
      }).addTo(map);

      // osobna warstwa dymków nad pinezkami i kontrolkami mapy
      map.createPane("agencyPopup");
      const popupPane = map.getPane("agencyPopup");
      if (popupPane) {
        popupPane.classList.add("agency-map-popup-pane");
        popupPane.style.zIndex = "650";
      }

      pinsRef.current = L.layerGroup().addTo(map);

      circleRef.current = L.circle(position, {
        radius: start.radiusKm * 1000,
        color: "#a8834a",
        fillColor: "#c4a574",
        fillOpacity: at ? AREA_FILL : 0,
        opacity: at ? 1 : 0,
        weight: 2,
        dashArray: "6 5",
      }).addTo(map);

      const marker = L.marker(position, {
        icon: centerIcon(L),
        draggable: true,
        keyboard: false,
        zIndexOffset: 500,
      });
      marker.on("drag", (e) => {
        const p = (e.target as import("leaflet").Marker).getLatLng();
        circleRef.current?.setLatLng(p);
      });
      marker.on("dragend", (e) => {
        const p = (e.target as import("leaflet").Marker).getLatLng();
        onPickRef.current(p.lat, p.lng);
      });
      markerRef.current = marker;
      if (at) marker.addTo(map);

      map.on("click", (e) => onPickRef.current(e.latlng.lat, e.latlng.lng));

      if (!at && start.points.length > 0) {
        const bounds = L.latLngBounds(
          start.points.map((p) => [p.lat, p.lng] as [number, number]),
        );
        map.fitBounds(bounds.pad(0.3), { animate: false, maxZoom: 12 });
      }

      observer = new ResizeObserver(() =>
        map.invalidateSize({ animate: false }),
      );
      observer.observe(el);

      mapRef.current = map;
      map.invalidateSize({ animate: false });
      if (!cancelled) setReady(true);
    }

    void init();

    return () => {
      cancelled = true;
      observer?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      circleRef.current = null;
      markerRef.current = null;
      pinsRef.current = null;
    };
  }, []);

  // pinezki z dymkiem podglądu przypiętym do kropki
  useEffect(() => {
    const L = leafletRef.current;
    const layer = pinsRef.current;
    if (!ready || !L || !layer) return;

    layer.clearLayers();
    const ordered = [...points].sort(
      (a, b) => Number(a.inRadius) - Number(b.inRadius),
    );
    for (const p of ordered) {
      const m = L.marker([p.lat, p.lng], {
        icon: propertyIcon(L, p.type, p.inRadius),
        opacity: 1,
        zIndexOffset: p.inRadius ? 200 : 50,
      });
      m.bindPopup(popupHtml(p, locale), {
        maxWidth: 280,
        minWidth: 240,
        offset: [0, -6],
        autoPan: true,
        autoPanPadding: [24, 24],
        closeButton: true,
        className: "agency-map-popup-root",
        pane: "agencyPopup",
      });
      m.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
      });
      m.addTo(layer);
    }
  }, [ready, points, locale]);

  useEffect(() => {
    const map = mapRef.current;
    const circle = circleRef.current;
    if (!ready || !map || !circle) return;

    if (!center) {
      circle.setStyle({ opacity: 0, fillOpacity: 0 });
      markerRef.current?.remove();
      return;
    }

    circle.setLatLng([center.lat, center.lng]);
    circle.setRadius(radiusKm * 1000);
    circle.setStyle({ opacity: 1, fillOpacity: AREA_FILL });
    markerRef.current?.setLatLng([center.lat, center.lng]).addTo(map);
  }, [ready, center, radiusKm]);

  useEffect(() => {
    const map = mapRef.current;
    const circle = circleRef.current;
    if (!ready || !map || !circle || !fitToken) return;
    map.closePopup();
    map.fitBounds(circle.getBounds().pad(0.08), {
      animate: true,
      duration: 0.5,
    });
  }, [ready, fitToken]);

  return (
    <>
      <div ref={elRef} className="absolute inset-0 bg-muted" />
      <AnimatePresence>
        {!ready ? (
          <motion.div
            key="loading"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="pointer-events-none absolute inset-0 z-[500] flex items-center justify-center bg-muted text-sm text-foreground/50"
          >
            {translate(locale, "public.map.loading")}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
