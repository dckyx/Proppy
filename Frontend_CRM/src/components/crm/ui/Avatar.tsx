/**
 * Okrągły awatar z inicjałami. Kolor wynika z imienia i nazwiska, więc ta sama
 * osoba ma zawsze ten sam kolor — łatwiej ją odnaleźć wzrokiem na liście.
 */

const TONES = [
  "bg-sky-500/15 text-sky-800",
  "bg-emerald-500/15 text-emerald-800",
  "bg-amber-500/20 text-amber-900",
  "bg-violet-500/15 text-violet-800",
  "bg-rose-500/15 text-rose-800",
  "bg-teal-500/15 text-teal-800",
];

const SIZES = {
  sm: "h-6 w-6 text-[10px]",
  md: "h-9 w-9 text-xs",
  lg: "h-11 w-11 text-sm",
} as const;

function initialsOf(name: string): string {
  // Do inicjałów bierzemy tylko człony zaczynające się od litery.
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => /^\p{L}/u.test(part));
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "";
  return (first + last).toUpperCase();
}

function toneOf(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length];
}

type AvatarProps = {
  name: string;
  size?: keyof typeof SIZES;
  className?: string;
};

export function Avatar({ name, size = "md", className = "" }: AvatarProps) {
  return (
    <span
      aria-hidden
      className={[
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold",
        SIZES[size],
        toneOf(name),
        className,
      ].join(" ")}
    >
      {initialsOf(name)}
    </span>
  );
}
