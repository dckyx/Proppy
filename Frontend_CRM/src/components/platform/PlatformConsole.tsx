/** Panel administratora platformy: bramka logowania, układ z paskiem bocznym i strony. */
"use client";

import {
  Building2,
  Inbox,
  LineChart,
  LayoutDashboard,
  LogOut,
  Monitor,
  Moon,
  ScrollText,
  Settings as SettingsIcon,
  Sun,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  AdminApiError,
  call,
  type Agency,
  type Inquiry,
  type PlatformSettings,
} from "@/lib/platform/platform-admin";
import { useSaasTheme, type SaasTheme } from "@/lib/platform/saas-theme";
import { ProppyLogo } from "@/components/brand/ProppyLogo";
import { AdminContext } from "./context";
import { AgenciesPage } from "./AgenciesPage";
import { AuditPage } from "./AuditPage";
import { InquiriesPage } from "./InquiriesPage";
import { MarketPricesPage } from "./MarketPricesPage";
import { OverviewPage } from "./OverviewPage";
import { PlatformLogin, logout } from "./PlatformLogin";
import { SettingsPage } from "./SettingsPage";
import { Button, FeedbackProvider, Segmented, errorText, useToast } from "./ui";

type Page =
  | "overview"
  | "agencies"
  | "inquiries"
  | "market"
  | "audit"
  | "settings";

const NAV: { id: Page; label: string; icon: ReactNode }[] = [
  {
    id: "overview",
    label: "Przegląd",
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    id: "agencies",
    label: "Biura i domeny",
    icon: <Building2 className="h-4 w-4" />,
  },
  {
    id: "inquiries",
    label: "Zapytania",
    icon: <Inbox className="h-4 w-4" />,
  },
  {
    id: "market",
    label: "Ceny rynkowe",
    icon: <LineChart className="h-4 w-4" />,
  },
  {
    id: "audit",
    label: "Dziennik zdarzeń",
    icon: <ScrollText className="h-4 w-4" />,
  },
  {
    id: "settings",
    label: "Ustawienia",
    icon: <SettingsIcon className="h-4 w-4" />,
  },
];

const THEMES: { value: SaasTheme; label: ReactNode; title: string }[] = [
  {
    value: "light",
    label: <Sun className="h-3.5 w-3.5" />,
    title: "Motyw jasny",
  },
  {
    value: "system",
    label: <Monitor className="h-3.5 w-3.5" />,
    title: "Motyw systemowy",
  },
  {
    value: "dark",
    label: <Moon className="h-3.5 w-3.5" />,
    title: "Motyw ciemny",
  },
];

function Shell() {
  const toast = useToast();
  const { theme, setTheme } = useSaasTheme();
  const [phase, setPhase] = useState<"loading" | "login" | "app">("loading");
  const [page, setPage] = useState<Page>("overview");
  const [agencies, setAgencies] = useState<Agency[] | null>(null);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [inquiryCount, setInquiryCount] = useState(0);

  const reload = useCallback(async () => {
    const res = await call<{ results: Agency[] }>("GET", "agencies");
    setAgencies(res.results);
  }, []);

  const boot = useCallback(async () => {
    try {
      const [, s, inq] = await Promise.all([
        reload(),
        call<PlatformSettings>("GET", "settings"),
        call<Inquiry[]>("GET", "inquiries"),
      ]);
      setSettings(s);
      setInquiryCount(inq.filter((i) => !i.handled).length);
      setPhase("app");
    } catch {
      setPhase("login");
    }
  }, [reload]);
  useEffect(() => {
    void boot();
  }, [boot]);

  const ctx = useMemo(
    () => ({
      agencies,
      settings,
      setSettings,
      inquiryCount,
      setInquiryCount,
      reload,
      upsert: (a: Agency) =>
        setAgencies((all) =>
          all ? all.map((x) => (x.id === a.id ? a : x)) : all,
        ),
      fail: (e: unknown) => {
        if (e instanceof AdminApiError && e.status === 403) {
          setAgencies(null);
          setPhase("login");
          toast.error("Sesja wygasła. Zaloguj się ponownie.");
        } else {
          toast.error(errorText(e));
        }
      },
    }),
    [agencies, settings, inquiryCount, reload, toast],
  );

  if (phase === "loading") return null;
  if (phase === "login") return <PlatformLogin onDone={boot} />;

  const current = NAV.find((n) => n.id === page)!;
  const doLogout = async () => {
    await logout().catch(() => undefined);
    setAgencies(null);
    setPhase("login");
  };

  return (
    <AdminContext.Provider value={ctx}>
      <div className="min-h-screen bg-stone-100 text-stone-900 lg:grid lg:grid-cols-[250px_1fr] dark:bg-stone-950 dark:text-stone-100">
        <aside className="sticky top-0 hidden h-screen flex-col border-r border-stone-200 bg-white px-3 py-5 lg:flex dark:border-white/10 dark:bg-stone-900">
          <div className="mb-6 flex items-center gap-2.5 px-2">
            <ProppyLogo variant="mark" className="h-9" />
            <div className="leading-tight">
              <p className="text-sm font-semibold">Panel platformy</p>
              <p className="text-xs text-stone-500">Super administrator</p>
            </div>
          </div>
          <nav className="space-y-1" aria-label="Sekcje panelu">
            {NAV.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => setPage(n.id)}
                aria-current={page === n.id ? "page" : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  page === n.id
                    ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                    : "text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-white/5"
                }`}
              >
                {n.icon}
                {n.label}
                {n.id === "inquiries" && inquiryCount > 0 ? (
                  <span className="ml-auto rounded-full bg-[#c45c26] px-1.5 text-[10px] font-semibold text-white">
                    {inquiryCount}
                  </span>
                ) : null}
              </button>
            ))}
          </nav>
          <div className="mt-auto space-y-3 px-1">
            <Segmented
              value={theme}
              onChange={setTheme}
              options={THEMES}
              className="w-full [&>button]:flex-1 [&>button]:justify-center"
            />
            <Button
              variant="ghost"
              className="w-full justify-start"
              onClick={doLogout}
            >
              <LogOut className="h-4 w-4" /> Wyloguj
            </Button>
          </div>
        </aside>

        <div className="min-w-0">
          <header className="sticky top-0 z-30 border-b border-stone-200 bg-stone-100/80 backdrop-blur dark:border-white/10 dark:bg-stone-950/80">
            <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-8">
              <h1 className="text-lg font-semibold tracking-tight">
                {current.label}
              </h1>
              <div className="flex items-center gap-2 lg:hidden">
                <Segmented value={theme} onChange={setTheme} options={THEMES} />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={doLogout}
                  aria-label="Wyloguj"
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <nav
              className="flex gap-1 overflow-x-auto px-3 pb-2 lg:hidden"
              aria-label="Sekcje panelu"
            >
              {NAV.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setPage(n.id)}
                  className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium ${
                    page === n.id
                      ? "bg-indigo-600 text-white"
                      : "text-stone-600 dark:text-stone-400"
                  }`}
                >
                  {n.icon}
                  {n.label}
                </button>
              ))}
            </nav>
          </header>

          <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">
            {page === "overview" ? <OverviewPage onNavigate={setPage} /> : null}
            {page === "agencies" ? <AgenciesPage /> : null}
            {page === "inquiries" ? <InquiriesPage /> : null}
            {page === "market" ? <MarketPricesPage /> : null}
            {page === "audit" ? <AuditPage /> : null}
            {page === "settings" ? <SettingsPage /> : null}
          </main>
        </div>
      </div>
    </AdminContext.Provider>
  );
}

export function PlatformConsole() {
  return (
    <FeedbackProvider>
      <Shell />
    </FeedbackProvider>
  );
}
