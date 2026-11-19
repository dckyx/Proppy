"use client";

import type { PropertyType } from "@/types";
import { checkboxClass, FormField, inputClass } from "@/components/crm/ui";

export type FlatForm = {
  rooms: string;
  floor: string;
  total_floors: string;
  market_type: "primary" | "secondary";
  finish: string;
  ownership: string;
  rent_admin: string;
  deposit: string;
  build_year: string;
};

export type HouseForm = {
  plot_area: string;
  floors: string;
  roof: string;
  building_type: string;
  finish: string;
  recreational: boolean;
  build_year: string;
};

export type PlotForm = {
  plot_type: string;
  shape: string;
  road_access: string;
  has_mpzp: boolean;
  has_wz: boolean;
  width: string;
  length: string;
};

export const defaultFlatForm: FlatForm = {
  rooms: "2",
  floor: "1",
  total_floors: "4",
  market_type: "secondary",
  finish: "good",
  ownership: "full_ownership",
  rent_admin: "0",
  deposit: "",
  build_year: "",
};

export const defaultHouseForm: HouseForm = {
  plot_area: "",
  floors: "2",
  roof: "gable",
  building_type: "detached",
  finish: "good",
  recreational: false,
  build_year: "",
};

export const defaultPlotForm: PlotForm = {
  plot_type: "building",
  shape: "irregular",
  road_access: "asphalt",
  has_mpzp: false,
  has_wz: false,
  width: "",
  length: "",
};

function str(value: unknown, fallback = ""): string {
  if (value == null || value === "") return fallback;
  return String(value);
}

function boolFromApi(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (value == null) return false;
  const s = String(value).toLowerCase();
  return s === "tak" || s === "true" || s === "1";
}

export function flatFromApi(raw: Record<string, unknown> | null): FlatForm {
  if (!raw) return defaultFlatForm;
  return {
    rooms: str(raw.rooms, "2"),
    floor: str(raw.floor, "0"),
    total_floors: str(raw.total_floors, "1"),
    market_type:
      raw.market_type === "primary" || raw.market_type === "secondary"
        ? raw.market_type
        : "secondary",
    finish: str(raw.finish, "good"),
    ownership: str(raw.ownership, "full_ownership"),
    rent_admin: str(raw.rent_admin, "0"),
    deposit: str(raw.deposit),
    build_year: str(raw.build_year),
  };
}

export function houseFromApi(raw: Record<string, unknown> | null): HouseForm {
  if (!raw) return defaultHouseForm;
  return {
    plot_area: str(raw.plot_area),
    floors: str(raw.floors, "1"),
    roof: str(raw.roof, "gable"),
    building_type: str(raw.building_type, "detached"),
    finish: str(raw.finish, "good"),
    recreational: Boolean(raw.recreational),
    build_year: str(raw.build_year),
  };
}

export function plotFromApi(raw: Record<string, unknown> | null): PlotForm {
  if (!raw) return defaultPlotForm;
  return {
    plot_type: str(raw.plot_type, "building"),
    shape: str(raw.shape, "irregular"),
    road_access: str(raw.road_access, "asphalt"),
    has_mpzp: boolFromApi(raw.mpzp),
    has_wz: boolFromApi(raw.wz),
    width: str(raw.width),
    length: str(raw.length),
  };
}

export function flatToPayload(form: FlatForm): Record<string, unknown> {
  return {
    rooms: Number(form.rooms) || 1,
    floor: Number(form.floor) || 0,
    total_floors: Number(form.total_floors) || 1,
    market_type: form.market_type,
    finish: form.finish,
    ownership: form.ownership,
    rent_admin: Number(form.rent_admin) || 0,
    ...(form.deposit !== "" ? { deposit: Number(form.deposit) } : {}),
    ...(form.build_year !== "" ? { build_year: Number(form.build_year) } : {}),
  };
}

export function houseToPayload(form: HouseForm): Record<string, unknown> {
  return {
    plot_area: Number(form.plot_area) || 1,
    floors: Number(form.floors) || 1,
    roof: form.roof,
    building_type: form.building_type,
    finish: form.finish,
    recreational: form.recreational,
    ...(form.build_year !== "" ? { build_year: Number(form.build_year) } : {}),
  };
}

export function plotToPayload(form: PlotForm): Record<string, unknown> {
  return {
    plot_type: form.plot_type,
    shape: form.shape,
    road_access: form.road_access,
    mpzp: form.has_mpzp ? "tak" : null,
    wz: form.has_wz ? "tak" : null,
    ...(form.width !== "" ? { width: Number(form.width) } : {}),
    ...(form.length !== "" ? { length: Number(form.length) } : {}),
  };
}

type Props = {
  propertyType: PropertyType;
  isSale: boolean;
  disabled?: boolean;
  flat: FlatForm;
  house: HouseForm;
  plot: PlotForm;
  onFlatChange: (next: FlatForm) => void;
  onHouseChange: (next: HouseForm) => void;
  onPlotChange: (next: PlotForm) => void;
};

export function PropertyTypeDetailsFields({
  propertyType,
  isSale,
  disabled,
  flat,
  house,
  plot,
  onFlatChange,
  onHouseChange,
  onPlotChange,
}: Props) {
  if (propertyType === "flat") {
    return (
      <div className="grid gap-3.5 sm:grid-cols-2">
        <FormField label="Liczba pokoi">
          <input
            type="number"
            min={1}
            value={flat.rooms}
            disabled={disabled}
            onChange={(e) => onFlatChange({ ...flat, rooms: e.target.value })}
            className={inputClass}
          />
        </FormField>
        <FormField label="Piętro">
          <input
            type="number"
            value={flat.floor}
            disabled={disabled}
            onChange={(e) => onFlatChange({ ...flat, floor: e.target.value })}
            className={inputClass}
          />
        </FormField>
        <FormField label="Liczba pięter w budynku">
          <input
            type="number"
            min={1}
            value={flat.total_floors}
            disabled={disabled}
            onChange={(e) =>
              onFlatChange({ ...flat, total_floors: e.target.value })
            }
            className={inputClass}
          />
        </FormField>
        <FormField label="Rok budowy">
          <input
            type="number"
            placeholder="np. 2018"
            value={flat.build_year}
            disabled={disabled}
            onChange={(e) =>
              onFlatChange({ ...flat, build_year: e.target.value })
            }
            className={inputClass}
          />
        </FormField>
        <FormField label="Rynek">
          <select
            value={flat.market_type}
            disabled={disabled}
            onChange={(e) =>
              onFlatChange({
                ...flat,
                market_type: e.target.value as "primary" | "secondary",
              })
            }
            className={inputClass}
          >
            <option value="secondary">Wtórny</option>
            <option value="primary">Pierwotny</option>
          </select>
        </FormField>
        <FormField label="Standard wykończenia">
          <select
            value={flat.finish}
            disabled={disabled}
            onChange={(e) => onFlatChange({ ...flat, finish: e.target.value })}
            className={inputClass}
          >
            <option value="to_renovate">Do remontu</option>
            <option value="developer">Deweloperski</option>
            <option value="good">Dobry</option>
            <option value="high">Wysoki</option>
            <option value="luxury">Luksusowy</option>
          </select>
        </FormField>
        <FormField label="Forma własności">
          <select
            value={flat.ownership}
            disabled={disabled}
            onChange={(e) =>
              onFlatChange({ ...flat, ownership: e.target.value })
            }
            className={inputClass}
          >
            <option value="full_ownership">Pełna własność</option>
            <option value="cooperative">Spółdzielcze</option>
            <option value="share">Udział</option>
            <option value="other">Inne</option>
          </select>
        </FormField>
        <FormField label="Czynsz administracyjny (zł)">
          <input
            type="number"
            min={0}
            value={flat.rent_admin}
            disabled={disabled}
            onChange={(e) =>
              onFlatChange({ ...flat, rent_admin: e.target.value })
            }
            className={inputClass}
          />
        </FormField>
        {!isSale ? (
          <FormField label="Kaucja (zł)">
            <input
              type="number"
              min={0}
              value={flat.deposit}
              disabled={disabled}
              onChange={(e) =>
                onFlatChange({ ...flat, deposit: e.target.value })
              }
              className={inputClass}
            />
          </FormField>
        ) : null}
      </div>
    );
  }

  if (propertyType === "house") {
    return (
      <div className="grid gap-3.5 sm:grid-cols-2">
        <FormField label="Powierzchnia działki (m²)">
          <input
            type="number"
            min={1}
            value={house.plot_area}
            disabled={disabled}
            onChange={(e) =>
              onHouseChange({ ...house, plot_area: e.target.value })
            }
            className={inputClass}
          />
        </FormField>
        <FormField label="Liczba kondygnacji">
          <input
            type="number"
            min={1}
            value={house.floors}
            disabled={disabled}
            onChange={(e) =>
              onHouseChange({ ...house, floors: e.target.value })
            }
            className={inputClass}
          />
        </FormField>
        <FormField label="Rodzaj dachu">
          <input
            value={house.roof}
            disabled={disabled}
            onChange={(e) => onHouseChange({ ...house, roof: e.target.value })}
            className={inputClass}
          />
        </FormField>
        <FormField label="Typ zabudowy">
          <input
            value={house.building_type}
            disabled={disabled}
            onChange={(e) =>
              onHouseChange({ ...house, building_type: e.target.value })
            }
            className={inputClass}
          />
        </FormField>
        <FormField label="Standard wykończenia">
          <select
            value={house.finish}
            disabled={disabled}
            onChange={(e) =>
              onHouseChange({ ...house, finish: e.target.value })
            }
            className={inputClass}
          >
            <option value="to_renovate">Do remontu</option>
            <option value="developer">Deweloperski</option>
            <option value="good">Dobry</option>
            <option value="high">Wysoki</option>
            <option value="luxury">Luksusowy</option>
          </select>
        </FormField>
        <FormField label="Rok budowy">
          <input
            type="number"
            placeholder="np. 2015"
            value={house.build_year}
            disabled={disabled}
            onChange={(e) =>
              onHouseChange({ ...house, build_year: e.target.value })
            }
            className={inputClass}
          />
        </FormField>
        <label className="col-span-full flex items-center gap-2 pt-1 text-sm text-foreground/80">
          <input
            type="checkbox"
            checked={house.recreational}
            disabled={disabled}
            onChange={(e) =>
              onHouseChange({ ...house, recreational: e.target.checked })
            }
            className={checkboxClass}
          />
          Dom rekreacyjny / całoroczny
        </label>
      </div>
    );
  }

  return (
    <div className="grid gap-3.5 sm:grid-cols-2">
      <FormField label="Przeznaczenie działki">
        <input
          value={plot.plot_type}
          disabled={disabled}
          onChange={(e) => onPlotChange({ ...plot, plot_type: e.target.value })}
          className={inputClass}
        />
      </FormField>
      <FormField label="Kształt">
        <input
          value={plot.shape}
          disabled={disabled}
          onChange={(e) => onPlotChange({ ...plot, shape: e.target.value })}
          className={inputClass}
        />
      </FormField>
      <FormField label="Dojazd">
        <input
          value={plot.road_access}
          disabled={disabled}
          onChange={(e) =>
            onPlotChange({ ...plot, road_access: e.target.value })
          }
          className={inputClass}
        />
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Szerokość (m)">
          <input
            type="number"
            value={plot.width}
            disabled={disabled}
            onChange={(e) => onPlotChange({ ...plot, width: e.target.value })}
            className={inputClass}
          />
        </FormField>
        <FormField label="Długość (m)">
          <input
            type="number"
            value={plot.length}
            disabled={disabled}
            onChange={(e) => onPlotChange({ ...plot, length: e.target.value })}
            className={inputClass}
          />
        </FormField>
      </div>
      <div className="col-span-full flex flex-wrap gap-6 pt-1 text-sm text-foreground/80">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={plot.has_mpzp}
            disabled={disabled}
            onChange={(e) =>
              onPlotChange({ ...plot, has_mpzp: e.target.checked })
            }
            className={checkboxClass}
          />
          Objęta MPZP
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={plot.has_wz}
            disabled={disabled}
            onChange={(e) =>
              onPlotChange({ ...plot, has_wz: e.target.checked })
            }
            className={checkboxClass}
          />
          Wydane warunki zabudowy (WZ)
        </label>
      </div>
    </div>
  );
}
