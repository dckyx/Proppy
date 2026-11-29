"use client";

/**
 * Strona główna SaaS: kroki 01–06 po jednej stronie, a w tle po przeciwnej stronie
 * pokazuje się zrzut z aplikacji odpowiadający aktualnemu krokowi (zmienia się przy przewijaniu).
 */

import Link from "next/link";
import {
  MotionConfig,
  motion,
  useScroll,
  useTransform,
  type MotionValue,
} from "motion/react";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  FileText,
  Globe,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { copy, useLocale } from "@/lib/i18n";

type Step = { icon: LucideIcon; title: string; body: string; src: string };

const ICONS = [Globe, Users, Sparkles, CalendarDays, FileText, Building2];
const SHOTS = [
  "/saas/site.jpg",
  "/saas/clients.jpg",
  "/saas/matches.jpg",
  "/saas/calendar.jpg",
  "/saas/contracts.jpg",
  "/saas/listings.jpg",
];

export function SaasHome() {
  const { locale } = useLocale();
  const t = copy(locale, {
    pl: {
      title: "Proppy - CRM dla biur nieruchomości",
      lead: "Tu leży serce Twojego biura. Miej pod kontrolą oferty, klientów i całe biuro w jednej przestrzeni.",
      cta: "Napisz do nas",
      more: "Zobacz funkcje",
      steps: [
        {
          title: "Strona biura",
          body: "Własna strona WWW z ofertami, hostowana na Twojej własnej domenie.",
        },
        { title: "Klienci", body: "Miej każdego klienta zawsze pod ręką." },
        {
          title: "Dopasowania",
          body: "Porównuj oferty z wymaganiami swoich klientów.",
        },
        {
          title: "Kalendarz",
          body: "Twój dzień, dzień Twojego zespołu - Ty planujesz i decydujesz.",
        },
        {
          title: "Umowy",
          body: "Bezpieczne miejsce na dokumenty Twojego biura.",
        },
        {
          title: "Oferty",
          body: "Mieszkania, domy i działki, sprzedaż i wynajem - wszystko w jednym miejscu.",
        },
      ],
      closingTitle: "Witamy w Twoim nowym biurze.",
      closingLead: "Napisz do nas. Założymy konto i pomożemy w starcie.",
    },
    en: {
      title: "Proppy - CRM for real estate agencies",
      lead: "This is the heart of your real estate agency. Keep listings, clients, and the entire agency under control in one workspace.",
      cta: "Contact us",
      more: "See features",
      steps: [
        {
          title: "Agency website",
          body: "Your own website with listings, hosted on your own domain.",
        },
        {
          title: "Clients",
          body: "Keep every client always within reach.",
        },
        {
          title: "Matching",
          body: "Compare listings with your clients' requirements.",
        },
        {
          title: "Calendar",
          body: "Plan your day and your team's day - you decide.",
        },
        {
          title: "Contracts",
          body: "A secure place for your agency's documents.",
        },
        {
          title: "Listings",
          body: "Flats, houses and plots, for sale and rent - everything in one place.",
        },
      ],
      closingTitle: "Welcome to your brand new agency.",
      closingLead:
        "Write to us. We will set up the account and help you get started.",
    },
  });

  const steps: Step[] = t.steps.map((s, i) => ({
    ...s,
    icon: ICONS[i],
    src: SHOTS[i],
  }));
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLElement | null)[]>([]);

  // Aktywny krok = ten, który przecina środek ekranu.
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting)
            setActive(Number((e.target as HTMLElement).dataset.index));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  // Telefon: zrzuty na cały ekran, bez przesunięć na boki.
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Ciągła pozycja przewijania wyrażona w krokach: 0 = środek kroku 01, 1 = środek kroku 02…
  // Zrzuty reagują na nią płynnie zamiast przełączać się skokowo.
  const sectionRef = useRef<HTMLElement>(null);
  const layout = useRef({ top: 0, step: 1, vh: 1 });
  const { scrollY } = useScroll();
  useEffect(() => {
    const measure = () => {
      const sec = sectionRef.current;
      const first = refs.current[0];
      if (!sec || !first) return;
      layout.current = {
        top: sec.getBoundingClientRect().top + window.scrollY,
        step: first.offsetHeight,
        vh: window.innerHeight,
      };
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  const pos = useTransform(scrollY, (y) => {
    const { top, step, vh } = layout.current;
    return (y + vh / 2 - top) / step - 0.5;
  });
  const overlay = useTransform(pos, (v) => {
    // Telefon: tekst w pełni czytelny na środku kroku, a między krokami zrzut wyraźnie widać.
    const frac = Math.abs(v - Math.round(v)) * 2;
    const t = Math.min(1, Math.max(0, (frac - 0.35) / 0.4));
    return 0.4 - 0.32 * t;
  });

  // Sekcja końcowa: gdy wchodzi na ekran, zrzuty znikają.
  const [done, setDone] = useState(false);
  const closingRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = closingRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setDone(e.isIntersecting), {
      rootMargin: "0px 0px -12% 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="-mt-[72px]">
        <section className="flex min-h-[78vh] flex-col justify-center pb-10 pt-32">
          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-3xl font-[family-name:var(--font-saas-display)] text-5xl font-semibold leading-[1.04] tracking-tight text-[#1e3a5f] sm:text-7xl dark:text-[#9ec5e8]"
          >
            {t.title}
          </motion.h1>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.25 }}
            className="mt-6 max-w-lg text-lg text-stone-500 dark:text-[#a9b6cc]"
          >
            {t.lead}
          </motion.p>
          <div className="mt-8">
            <Buttons cta={t.cta} more={t.more} />
          </div>
        </section>

        <section
          ref={sectionRef}
          className="relative left-1/2 w-screen -translate-x-1/2"
        >
          {/* Warstwa tła: przyklejona do ekranu. Wszystkie zrzuty leżą jedna na drugiej i płynnie
              się przenikają; na telefonie każdy zajmuje cały ekran. Na końcu strony znika. */}
          <motion.div
            aria-hidden
            animate={{ opacity: done ? 0 : 1 }}
            transition={{ duration: 0.5 }}
            className="pointer-events-none sticky top-0 z-0 -mb-[100vh] h-screen overflow-hidden"
          >
            {steps.map((s, i) => (
              <ShotLayer
                key={s.src}
                src={s.src}
                index={i}
                pos={pos}
                mobile={mobile}
              />
            ))}
            {/* telefon: przyciemnienie pod tekstem, słabsze między krokami */}
            <motion.div
              style={{ opacity: overlay }}
              className="absolute inset-0 bg-[#f7f8fa] md:hidden dark:bg-[#0b1322]"
            />
            <div className="absolute right-5 top-1/2 hidden -translate-y-1/2 flex-col gap-2 md:flex">
              {steps.map((s, i) => (
                <span
                  key={s.title}
                  className={`block w-1.5 rounded-full transition-all duration-300 ${i === active ? "h-8 bg-[#1e3a5f] dark:bg-[#9ec5e8]" : "h-1.5 bg-[#1e3a5f]/25 dark:bg-white/25"}`}
                />
              ))}
            </div>
          </motion.div>

          <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6">
            {steps.map((s, i) => {
              const right = i % 2 === 1;
              const on = i === active;
              return (
                <article
                  key={s.title}
                  data-index={i}
                  ref={(el) => {
                    refs.current[i] = el;
                  }}
                  className="flex min-h-[120vh] items-center md:min-h-[85vh]"
                >
                  <div
                    className={`w-full rounded-3xl bg-white/90 p-6 shadow-xl ring-1 ring-[#1e3a5f]/10 backdrop-blur-md transition-opacity duration-500 md:w-[40%] md:rounded-none md:bg-transparent md:p-0 md:shadow-none md:ring-0 md:backdrop-blur-none dark:bg-[#131f35]/90 dark:ring-white/10 dark:md:bg-transparent ${right ? "md:ml-auto" : ""} ${on ? "opacity-100" : "opacity-35"}`}
                  >
                    <p className="font-[family-name:var(--font-saas-display)] text-7xl font-semibold leading-none text-[#1e3a5f]/20 dark:text-[#9ec5e8]/25">
                      {String(i + 1).padStart(2, "0")}
                    </p>
                    <h2 className="mt-3 flex items-center gap-3 font-[family-name:var(--font-saas-display)] text-3xl font-semibold tracking-tight sm:text-4xl">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f] text-white dark:bg-[#9ec5e8] dark:text-[#0b1322]">
                        <s.icon className="h-5 w-5" />
                      </span>
                      {s.title}
                    </h2>
                    <p className="mt-4 text-lg leading-relaxed text-stone-600 dark:text-[#a9b6cc]">
                      {s.body}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section
          ref={closingRef}
          className="relative z-10 bg-[#f7f8fa] py-24 text-center dark:bg-[#0b1322]"
        >
          <h2 className="font-[family-name:var(--font-saas-display)] text-3xl font-semibold tracking-tight sm:text-5xl">
            {t.closingTitle}
          </h2>
          <p className="mx-auto mt-4 max-w-md text-stone-500 dark:text-[#a9b6cc]">
            {t.closingLead}
          </p>
          <div className="mt-8 flex justify-center">
            <Buttons cta={t.cta} more={t.more} />
          </div>
        </section>
      </div>
    </MotionConfig>
  );
}

function Buttons({ cta, more }: { cta: string; more: string }) {
  return (
    <div className="flex flex-wrap gap-3">
      <Link
        href="/kontakt"
        className="group inline-flex items-center gap-2 rounded-full bg-[#1e3a5f] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#16304f] dark:bg-[#9ec5e8] dark:text-[#0b1322] dark:hover:bg-white"
      >
        {cta}
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
      </Link>
      <Link
        href="/funkcje"
        className="rounded-full border border-[#1e3a5f]/25 px-6 py-3 text-sm font-medium text-[#1e3a5f] transition hover:bg-[#1e3a5f]/5 dark:border-[#9ec5e8]/35 dark:text-[#9ec5e8] dark:hover:bg-white/5"
      >
        {more}
      </Link>
    </div>
  );
}

/** Jeden zrzut: widoczność, przesunięcie i skala wynikają z odległości od aktualnej pozycji przewijania. */
function ShotLayer({
  src,
  index,
  pos,
  mobile,
}: {
  src: string;
  index: number;
  pos: MotionValue<number>;
  mobile: boolean;
}) {
  const right = index % 2 === 0;
  const dist = useTransform(pos, (v) => Math.abs(v - index));
  // plateau widoczności przy środku kroku, płynne wygaszanie między krokami
  const opacity = useTransform(dist, (d) =>
    Math.min(1, Math.max(0, (0.85 - d) / 0.35)),
  );
  const x = useTransform(pos, (v) => {
    if (mobile) return 0;
    const d = Math.min(1, Math.abs(v - index) * 1.2);
    return (right ? 1 : -1) * 70 * d * d;
  });
  const scale = useTransform(dist, (d) => 1 - 0.05 * Math.min(1, d));
  return (
    <motion.div
      style={{ opacity, x, scale, zIndex: index }}
      className={`absolute inset-0 md:inset-auto md:top-1/2 md:w-[62vw] md:max-w-[980px] md:-translate-y-1/2 ${right ? "md:right-[-6vw]" : "md:left-[-6vw]"}`}
    >
      <div
        className={`h-full w-full overflow-hidden md:h-auto md:rounded-2xl md:shadow-[0_40px_100px_-30px_rgba(10,25,50,0.55)] md:ring-1 md:ring-[#1e3a5f]/15 dark:md:ring-white/15 ${
          right
            ? "md:[transform:perspective(1400px)_rotateY(-9deg)_rotateX(2deg)] md:[mask-image:linear-gradient(to_left,#000_55%,transparent)]"
            : "md:[transform:perspective(1400px)_rotateY(9deg)_rotateX(2deg)] md:[mask-image:linear-gradient(to_right,#000_55%,transparent)]"
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          className="h-full w-full object-cover object-left-top md:h-auto md:object-contain"
        />
      </div>
    </motion.div>
  );
}
