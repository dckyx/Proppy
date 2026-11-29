/**
 * Proste wykresy SVG dla pulpitu (bez zewnętrznych bibliotek).
 * Kolory z motywu biura: primary, accent, secondary.
 */

export const SERIES = [
  "var(--agency-primary)",
  "var(--agency-accent)",
  "color-mix(in srgb, var(--agency-primary) 45%, white)",
  "color-mix(in srgb, var(--agency-accent) 45%, white)",
  "color-mix(in srgb, var(--agency-secondary) 60%, white)",
  "#94a3b8",
] as const;

export function Legend({
  items,
}: {
  items: { label: string; color: string; value?: number | string }[];
}) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-foreground/70">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-sm"
            style={{ background: i.color }}
          />
          {i.label}
          {i.value !== undefined ? (
            <span className="font-semibold tabular-nums text-foreground">
              {i.value}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export type Slice = { label: string; value: number; color: string };

/** Wykres pierścieniowy z sumą w środku. */
export function Donut({
  slices,
  size = 132,
  centerLabel,
}: {
  slices: Slice[];
  size?: number;
  centerLabel?: string;
}) {
  const total = slices.reduce((a, s) => a + s.value, 0);
  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={slices.map((s) => `${s.label}: ${s.value}`).join(", ")}
    >
      <circle
        cx="50"
        cy="50"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.08}
        strokeWidth="13"
      />
      {total > 0
        ? slices
            .filter((s) => s.value > 0)
            .map((s) => {
              const len = (s.value / total) * c;
              const el = (
                <circle
                  key={s.label}
                  cx="50"
                  cy="50"
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="13"
                  strokeDasharray={`${Math.max(len - 1.2, 0)} ${c}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 50 50)"
                >
                  <title>{`${s.label}: ${s.value}`}</title>
                </circle>
              );
              offset += len;
              return el;
            })
        : null}
      <text
        x="50"
        y={centerLabel ? 49 : 54}
        textAnchor="middle"
        className="fill-primary text-[20px] font-semibold"
      >
        {total}
      </text>
      {centerLabel ? (
        <text
          x="50"
          y="62"
          textAnchor="middle"
          className="fill-foreground/50 text-[7px]"
        >
          {centerLabel}
        </text>
      ) : null}
    </svg>
  );
}

/** Poziome słupki z etykietą i wartością (jedna lub dwie serie). */
export function HBars({
  rows,
  series = 1,
  format = (n: number) => String(n),
}: {
  rows: { label: string; values: number[] }[];
  series?: 1 | 2;
  format?: (n: number) => string;
}) {
  const max = Math.max(1, ...rows.flatMap((r) => r.values));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
            <span className="truncate font-medium text-foreground/80">
              {r.label}
            </span>
            <span className="shrink-0 tabular-nums text-foreground/60">
              {r.values.map(format).join(" / ")}
            </span>
          </div>
          <div className="space-y-1">
            {r.values.slice(0, series).map((v, i) => (
              <div
                key={i}
                className="h-2 overflow-hidden rounded-full bg-primary/[0.07]"
              >
                <div
                  className="h-full rounded-full transition-[width] duration-700"
                  style={{
                    width: `${(v / max) * 100}%`,
                    background: SERIES[i],
                    minWidth: v > 0 ? 4 : 0,
                  }}
                />
              </div>
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Wykres kolumnowy: jedna lub dwie serie na kategorię. */
export function Columns({
  data,
  seriesCount = 1,
  height = 150,
  width = 320,
}: {
  data: { label: string; values: number[] }[];
  seriesCount?: 1 | 2;
  height?: number;
  /** Szerokość układu współrzędnych (szerszy dla widżetów na 4 kolumny). */
  width?: number;
}) {
  const max = Math.max(1, ...data.flatMap((d) => d.values));
  const W = width;
  const pad = { l: 22, r: 4, t: 8, b: 20 };
  const innerW = W - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const step = innerW / data.length;
  const barW = Math.min(width > 400 ? 26 : 18, (step - 6) / seriesCount);
  // Unikalne wartości osi (przy max=1 środek i góra byłyby takie same).
  const ticks = [...new Set([0, Math.ceil(max / 2), max])];
  return (
    <svg
      viewBox={`0 0 ${W} ${height}`}
      className="h-full w-full"
      role="img"
      preserveAspectRatio="xMidYMid meet"
    >
      {ticks.map((t) => {
        const y = pad.t + innerH - (t / max) * innerH;
        return (
          <g key={t}>
            <line
              x1={pad.l}
              x2={W - pad.r}
              y1={y}
              y2={y}
              stroke="currentColor"
              strokeOpacity={0.1}
            />
            <text
              x={pad.l - 4}
              y={y + 3}
              textAnchor="end"
              className="fill-foreground/45 text-[8px]"
            >
              {t}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const cx = pad.l + step * i + step / 2;
        return (
          <g key={d.label}>
            {d.values.slice(0, seriesCount).map((v, s) => {
              const h = (v / max) * innerH;
              const x = cx - (barW * seriesCount) / 2 + s * barW;
              return (
                <rect
                  key={s}
                  x={x}
                  y={pad.t + innerH - h}
                  width={barW - 1.5}
                  height={Math.max(h, v > 0 ? 1.5 : 0)}
                  rx={2}
                  fill={SERIES[s]}
                >
                  <title>{`${d.label}: ${v}`}</title>
                </rect>
              );
            })}
            <text
              x={cx}
              y={height - 6}
              textAnchor="middle"
              className="fill-foreground/50 text-[8px]"
            >
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Wykres liniowy trendu: jedna lub kilka serii na wspólnych etykietach osi X. */
export function Lines({
  labels,
  series,
  height = 170,
  width = 360,
  format = (n: number) => String(Math.round(n)),
}: {
  labels: string[];
  series: { name: string; color: string; values: (number | null)[] }[];
  height?: number;
  width?: number;
  format?: (n: number) => string;
}) {
  const all = series.flatMap((s) => s.values).filter((v): v is number => v != null);
  if (!all.length || labels.length < 2) return null;
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const span = hi - lo || hi * 0.1 || 1;
  const min = Math.max(0, lo - span * 0.15);
  const max = hi + span * 0.15;
  const pad = { l: 38, r: 8, t: 8, b: 20 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const x = (i: number) => pad.l + (i / (labels.length - 1)) * innerW;
  const y = (v: number) => pad.t + innerH - ((v - min) / (max - min)) * innerH;
  const ticks = [min, (min + max) / 2, max];
  const every = Math.ceil(labels.length / 4);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-full w-full"
      role="img"
      preserveAspectRatio="xMidYMid meet"
    >
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={pad.l}
            x2={width - pad.r}
            y1={y(t)}
            y2={y(t)}
            stroke="currentColor"
            strokeOpacity={0.1}
          />
          <text
            x={pad.l - 4}
            y={y(t) + 3}
            textAnchor="end"
            className="fill-foreground/45 text-[8px]"
          >
            {format(t)}
          </text>
        </g>
      ))}
      {labels.map((l, i) =>
        (labels.length - 1 - i) % every === 0 ? (
          <text
            key={l}
            x={x(i)}
            y={height - 6}
            textAnchor="middle"
            className="fill-foreground/45 text-[8px]"
          >
            {l}
          </text>
        ) : null,
      )}
      {series.map((s) => {
        const pts = s.values
          .map((v, i) => (v == null ? null : ([x(i), y(v), v, i] as const)))
          .filter((p): p is NonNullable<typeof p> => p != null);
        return (
          <g key={s.name}>
            <polyline
              points={pts.map((p) => `${p[0]},${p[1]}`).join(" ")}
              fill="none"
              stroke={s.color}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {pts.map((p) => (
              <circle key={p[3]} cx={p[0]} cy={p[1]} r={2.5} fill={s.color}>
                <title>{`${s.name}, ${labels[p[3]]}: ${format(p[2])}`}</title>
              </circle>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
