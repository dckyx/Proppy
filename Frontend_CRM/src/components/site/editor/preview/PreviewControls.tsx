/** Przycisk paska narzędzi i miejsce upuszczenia modułu w podglądzie edytora */
"use client";

export function ToolbarButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="rounded p-1 hover:bg-white/15 disabled:opacity-35 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

export function DropSlot({
  index,
  active,
  over,
  disabled,
  first,
  last,
  empty,
  onOver,
  onDrop,
}: {
  index: number;
  active: boolean;
  over: boolean;
  disabled?: boolean;
  first?: boolean;
  last?: boolean;
  empty?: boolean;
  onOver: (slot: number | null) => void;
  onDrop: (slot: number, dt: DataTransfer | null) => void;
}) {
  // stała wysokość równa odstępowi między sekcjami, żeby układ nie skakał przy przeciąganiu
  const height = empty ? "h-64" : first || last ? "h-8" : "h-12";
  return (
    <div
      className={`relative ${height}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) onOver(index);
      }}
      onDragLeave={() => onOver(null)}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!disabled) onDrop(index, e.dataTransfer);
      }}
    >
      {empty ? (
        <div
          className={[
            "pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed text-sm transition",
            over
              ? "border-sky-500 bg-sky-500/10 text-sky-700"
              : "border-foreground/15 text-foreground/50",
          ].join(" ")}
        >
          <span className="font-medium">Strona jest pusta</span>
          <span>
            Przeciągnij tutaj moduł z palety po lewej stronie edytora.
          </span>
        </div>
      ) : active && !disabled ? (
        <div
          className={[
            "pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center justify-center transition",
            over ? "h-10" : "h-1",
          ].join(" ")}
        >
          <div
            className={[
              "h-full w-full rounded-md transition",
              over
                ? "border-2 border-dashed border-sky-500 bg-sky-500/10"
                : "bg-sky-400/40",
            ].join(" ")}
          />
          {over ? (
            <span className="absolute rounded bg-sky-600 px-2 py-0.5 text-[11px] font-semibold text-white">
              Upuść tutaj
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
