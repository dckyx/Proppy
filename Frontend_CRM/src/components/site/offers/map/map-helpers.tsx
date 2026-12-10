/** Pomocnicze elementy mapy ofert: znaczniki, dymki, style i stałe */
"use client";

import type { PropertyType } from "@/types";
import { translate, type Locale } from "@/lib/i18n";
import {
  formatPrice,
  propertyTypeLabel,
  transactionLabel,
} from "@/lib/site/property-ui";

export type MapPoint = {
  id: number;
  lat: number;
  lng: number;
  slug: string;
  title: string;
  type: string;
  transaction: string;
  price: number;
  currency: string;
  area: number | null;
  rooms: number | null;
  city: string | null;
  image: string | null;
  description: string;
  inRadius: boolean;
};

const PIN_COLORS: Record<PropertyType | "default", string> = {
  flat: "#1d4ed8",
  house: "#0c1f1a",
  plot: "#b45309",
  default: "#64748b",
};

export const DEFAULT_RADIUS_KM = 5;
export const MIN_RADIUS_KM = 1;
export const MAX_RADIUS_KM = 50;
export const POLAND_CENTER: [number, number] = [52.069, 19.48];
export const AREA_FILL = 0.15;
export const EASE = [0.16, 1, 0.3, 1] as const;

function pinColor(type: string): string {
  if (type === "flat" || type === "house" || type === "plot") {
    return PIN_COLORS[type];
  }
  return PIN_COLORS.default;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function propertyIcon(
  L: typeof import("leaflet"),
  type: string,
  inRadius: boolean,
) {
  const color = pinColor(type);
  const opacity = inRadius ? 1 : 0.28;
  const size = inRadius ? 14 : 11;
  return L.divIcon({
    className: "",
    html: `<span style="display:block;width:${size}px;height:${size}px;border-radius:999px;background:${color};opacity:${opacity};border:${inRadius ? "2.5px" : "1.5px"} solid ${inRadius ? "#fff" : "rgba(255,255,255,.55)"};box-shadow:${inRadius ? "0 1px 4px rgba(0,0,0,.4)" : "none"}"></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export function centerIcon(L: typeof import("leaflet")) {
  return L.divIcon({
    className: "",
    html: `<span style="display:block;width:18px;height:18px;border-radius:999px;background:#c4a574;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.45)"></span>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

/** Dymek HTML przypięty do pinezki oferty */
export function popupHtml(point: MapPoint, locale: Locale): string {
  const highlights = [
    point.area ? `${point.area} m²` : null,
    point.rooms
      ? `${point.rooms} ${translate(locale, "public.map.roomsShort")}`
      : null,
    point.city,
    propertyTypeLabel(point.type, locale),
    transactionLabel(point.transaction, locale),
  ].filter(Boolean) as string[];

  const image = point.image
    ? `<img class="agency-map-popup__img" src="${escapeHtml(point.image)}" alt="" />`
    : `<div class="agency-map-popup__img agency-map-popup__img--empty">${escapeHtml(translate(locale, "public.map.noPhoto"))}</div>`;

  const badge = !point.inRadius
    ? `<span class="agency-map-popup__badge">${escapeHtml(translate(locale, "public.map.outsideBadge"))}</span>`
    : "";

  const description = point.description
    ? `<p class="agency-map-popup__desc">${escapeHtml(point.description)}</p>`
    : "";

  const facts = highlights.length
    ? `<p class="agency-map-popup__facts">${escapeHtml(highlights.join(" · "))}</p>`
    : "";

  return `
    <article class="agency-map-popup">
      <div class="agency-map-popup__media">
        ${image}
        ${badge}
      </div>
      <div class="agency-map-popup__body">
        <h3 class="agency-map-popup__title">${escapeHtml(point.title)}</h3>
        ${description}
        ${facts}
        <div class="agency-map-popup__row">
          <p class="agency-map-popup__price">${escapeHtml(formatPrice(point.price, point.currency, locale))}</p>
          <a class="agency-map-popup__link" href="/oferty/${escapeHtml(point.slug)}">${escapeHtml(translate(locale, "public.map.viewOffer"))}</a>
        </div>
      </div>
    </article>
  `;
}

const POPUP_STYLES = `
.agency-map-popup-pane .leaflet-popup-content-wrapper {
  padding: 0;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 12px 32px rgba(12, 31, 26, 0.22);
  border: 1px solid rgba(12, 31, 26, 0.12);
}
.agency-map-popup-pane .leaflet-popup-content {
  margin: 0;
  width: 260px !important;
  line-height: 1.35;
}
.agency-map-popup-pane .leaflet-popup-tip {
  background: #fff;
  box-shadow: none;
}
.agency-map-popup-pane .leaflet-popup-close-button {
  top: 6px !important;
  right: 8px !important;
  width: 26px !important;
  height: 26px !important;
  border-radius: 999px;
  background: rgba(255,255,255,.92) !important;
  color: #0c1f1a !important;
  font-size: 16px !important;
  line-height: 24px !important;
  font-weight: 500;
  box-shadow: 0 1px 4px rgba(0,0,0,.18);
}
.agency-map-popup {
  font-family: inherit;
  color: #0c1f1a;
  background: #fff;
}
.agency-map-popup__media {
  position: relative;
}
.agency-map-popup__img {
  display: block;
  width: 100%;
  height: 128px;
  object-fit: cover;
  background: #e8e4dc;
}
.agency-map-popup__img--empty {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  color: rgba(255,255,255,.75);
  background: linear-gradient(135deg, #0c1f1a, #1d4ed8);
}
.agency-map-popup__badge {
  position: absolute;
  left: 8px;
  top: 8px;
  border-radius: 6px;
  background: rgba(255,255,255,.92);
  padding: 2px 7px;
  font-size: 10px;
  font-weight: 500;
  color: rgba(12,31,26,.55);
}
.agency-map-popup__body {
  padding: 10px 12px 12px;
}
.agency-map-popup__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.3;
  color: #0c1f1a;
}
.agency-map-popup__desc {
  margin: 6px 0 0;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 11px;
  line-height: 1.45;
  color: rgba(12,31,26,.55);
}
.agency-map-popup__facts {
  margin: 6px 0 0;
  font-size: 11px;
  color: rgba(12,31,26,.5);
}
.agency-map-popup__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
}
.agency-map-popup__price {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: #a8834a;
}
.agency-map-popup__link {
  display: inline-flex;
  align-items: center;
  border-radius: 8px;
  background: #0c1f1a;
  padding: 6px 10px;
  font-size: 11px;
  font-weight: 500;
  color: #fff !important;
  text-decoration: none !important;
}
.agency-map-popup__link:hover {
  opacity: 0.9;
}
`;

export function ensurePopupStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById("agency-map-popup-styles")) return;
  const style = document.createElement("style");
  style.id = "agency-map-popup-styles";
  style.textContent = POPUP_STYLES;
  document.head.appendChild(style);
}

export async function cityLabelFor(lat: number, lng: number): Promise<string> {
  try {
    const qs = new URLSearchParams({ lat: String(lat), lng: String(lng) });
    const res = await fetch(`/api/public/geocode?${qs}`);
    if (!res.ok) return "";
    const geo = (await res.json()) as { city?: string };
    return geo.city ?? "";
  } catch {
    return "";
  }
}

export function MapPinIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 21s7-4.5 7-11a7 7 0 10-14 0c0 6.5 7 11 7 11z"
      />
      <circle cx="12" cy="10" r="2.25" />
    </svg>
  );
}
