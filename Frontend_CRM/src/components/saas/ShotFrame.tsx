type ShotFrameProps = {
  src: string;
  caption?: string;
  className?: string;
};

/** Tymczasowy zrzut ekranu — na razie zdjęcia kotów. */
export function ShotFrame({ src, caption, className = "" }: ShotFrameProps) {
  return (
    <figure className={className}>
      <div className="aspect-[16/10] overflow-hidden rounded-md bg-stone-200 ring-1 ring-[#1e3a5f]/12 dark:bg-stone-800 dark:ring-white/10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </div>
      {caption ? (
        <figcaption className="mt-3 text-sm text-stone-500 dark:text-stone-400">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

/** Tymczasowe obrazki — później wstawić prawdziwe zrzuty CRM. */
export const SHOTS = {
  dashboard: "https://placecats.com/960/600",
  listings: "https://placecats.com/961/601",
  publicSite: "https://placecats.com/962/602",
  calendar: "https://placecats.com/963/603",
  matches: "https://placecats.com/964/604",
  mobile: "https://placecats.com/600/900",
} as const;
