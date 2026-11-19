/** Wspólne elementy panelu platformy: przyciski, pola, modale, powiadomienia, potwierdzenia. */
"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, Loader2, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";

export const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Coś poszło nie tak.";

// --- przyciski ---------------------------------------------------------------

type Variant = "primary" | "secondary" | "ghost" | "danger";
const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-indigo-600 text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-indigo-600",
  secondary:
    "border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 dark:border-white/10 dark:bg-white/5 dark:text-stone-100 dark:hover:bg-white/10",
  ghost:
    "text-stone-600 hover:bg-stone-200/60 dark:text-stone-300 dark:hover:bg-white/10",
  danger:
    "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20",
};

export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  className = "",
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: "sm" | "md";
  loading?: boolean;
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
        size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-3.5 py-2 text-sm"
      } ${VARIANTS[variant]} ${className}`}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      {children}
    </button>
  );
}

// --- pola --------------------------------------------------------------------

export const inputCls =
  "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder-stone-400 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 dark:border-white/10 dark:bg-white/5 dark:text-stone-50 dark:placeholder-stone-500";

export function Field({
  label,
  hint,
  error,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: ReactNode;
  error?: string | null;
}) {
  return (
    <label className={`block space-y-1.5 text-sm ${className}`}>
      <span className="font-medium text-stone-700 dark:text-stone-300">
        {label}
      </span>
      <input {...props} className={inputCls} />
      {error ? (
        <span className="block text-xs text-red-600 dark:text-red-400">
          {error}
        </span>
      ) : hint ? (
        <span className="block text-xs text-stone-500">{hint}</span>
      ) : null}
    </label>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <p className="text-sm font-medium">{label}</p>
        {description ? (
          <p className="text-xs text-stone-500">{description}</p>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          checked ? "bg-indigo-600" : "bg-stone-300 dark:bg-stone-700"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
            checked ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className = "",
}: {
  value: T;
  onChange: (next: T) => void;
  options: { value: T; label: ReactNode; title?: string }[];
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={`inline-flex rounded-lg bg-stone-200/70 p-0.5 dark:bg-white/10 ${className}`}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
            value === o.value
              ? "bg-white text-stone-900 shadow-sm dark:bg-stone-700 dark:text-white"
              : "text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// --- karty i drobiazgi -----------------------------------------------------

export function Card({
  title,
  action,
  children,
  className = "",
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-stone-900 ${className}`}
    >
      {title || action ? (
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

const BADGES = {
  green:
    "bg-emerald-500/10 text-emerald-700 ring-emerald-600/20 dark:text-emerald-300",
  amber: "bg-amber-500/10 text-amber-700 ring-amber-600/20 dark:text-amber-300",
  stone: "bg-stone-500/10 text-stone-600 ring-stone-500/20 dark:text-stone-400",
  indigo:
    "bg-indigo-500/10 text-indigo-700 ring-indigo-600/20 dark:text-indigo-300",
  red: "bg-red-500/10 text-red-700 ring-red-600/20 dark:text-red-300",
} as const;

export function Badge({
  tone = "stone",
  children,
}: {
  tone?: keyof typeof BADGES;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${BADGES[tone]}`}
    >
      {children}
    </span>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-lg bg-stone-200 dark:bg-white/10 ${className}`}
    />
  );
}

export function EmptyState({
  icon,
  title,
  text,
}: {
  icon: ReactNode;
  title: string;
  text?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-2 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-stone-100 text-stone-400 dark:bg-white/5">
        {icon}
      </div>
      <p className="text-sm font-medium">{title}</p>
      {text ? <p className="max-w-xs text-xs text-stone-500">{text}</p> : null}
    </div>
  );
}

export function CopyButton({
  value,
  label = "Kopiuj",
}: {
  value: string;
  label?: string;
}) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
      className="rounded-md p-1.5 text-stone-400 transition hover:bg-stone-200/70 hover:text-stone-700 dark:hover:bg-white/10 dark:hover:text-stone-200"
    >
      {done ? (
        <Check className="h-4 w-4 text-emerald-500" />
      ) : (
        <Copy className="h-4 w-4" />
      )}
    </button>
  );
}

// --- czas ------------------------------------------------------------------

/** Bieżący czas odświeżany co 30 s (do "5 min temu"). */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function timeAgo(iso: string, now: number): string {
  const sec = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (sec < 60) return "przed chwilą";
  if (sec < 3600) return `${Math.floor(sec / 60)} min temu`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} godz. temu`;
  if (sec < 86400 * 30) return `${Math.floor(sec / 86400)} dn. temu`;
  return new Date(iso).toLocaleDateString("pl-PL");
}

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("pl-PL", {
    dateStyle: "medium",
    timeStyle: "short",
  });

// --- modal / panel boczny --------------------------------------------------

export function Modal({
  open,
  onClose,
  title,
  children,
  side = false,
  width = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  side?: boolean;
  width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            className="absolute inset-0 bg-stone-950/50 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className={`relative flex max-h-full w-full flex-col bg-white shadow-2xl dark:bg-stone-900 ${
              side
                ? `ml-auto h-full ${width} border-l border-stone-200 dark:border-white/10`
                : `m-auto ${width} rounded-2xl border border-stone-200 dark:border-white/10`
            }`}
            initial={
              side ? { x: 40, opacity: 0 } : { y: 16, opacity: 0, scale: 0.98 }
            }
            animate={
              side ? { x: 0, opacity: 1 } : { y: 0, opacity: 1, scale: 1 }
            }
            exit={
              side ? { x: 40, opacity: 0 } : { y: 16, opacity: 0, scale: 0.98 }
            }
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
          >
            <header className="flex items-center justify-between gap-3 border-b border-stone-200 px-5 py-4 dark:border-white/10">
              <h2 className="text-base font-semibold">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Zamknij"
                className="rounded-md p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

// --- powiadomienia ---------------------------------------------------------

type Toast = { id: number; tone: "ok" | "error"; text: string };
const ToastContext = createContext<{
  ok: (t: string) => void;
  error: (t: string) => void;
} | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast poza ToastProvider");
  return ctx;
}

// --- potwierdzenia ---------------------------------------------------------

type ConfirmOptions = {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
};
type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = createContext<ConfirmFn | null>(null);

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm poza ToastProvider");
  return ctx;
}

/** Dostarcza useToast i useConfirm całemu panelowi. */
export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dialog, setDialog] = useState<
    (ConfirmOptions & { resolve: (v: boolean) => void }) | null
  >(null);
  const seq = useRef(0);

  const push = useCallback((tone: Toast["tone"], text: string) => {
    const id = ++seq.current;
    setToasts((t) => [...t, { id, tone, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  const toast = useMemo(
    () => ({
      ok: (t: string) => push("ok", t),
      error: (t: string) => push("error", t),
    }),
    [push],
  );

  const confirm = useCallback<ConfirmFn>(
    (options) => new Promise((resolve) => setDialog({ ...options, resolve })),
    [],
  );
  const close = (value: boolean) => {
    dialog?.resolve(value);
    setDialog(null);
  };

  return (
    <ToastContext.Provider value={toast}>
      <ConfirmContext.Provider value={confirm}>
        {children}
        <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 40 }}
                role={t.tone === "error" ? "alert" : "status"}
                className={`pointer-events-auto rounded-xl border px-4 py-3 text-sm shadow-lg backdrop-blur ${
                  t.tone === "error"
                    ? "border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-950/80 dark:text-red-200"
                    : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/80 dark:text-emerald-200"
                }`}
              >
                {t.text}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
        <Modal
          open={dialog !== null}
          onClose={() => close(false)}
          title={dialog?.title ?? ""}
          width="max-w-md"
        >
          <p className="text-sm text-stone-600 dark:text-stone-300">
            {dialog?.message}
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <Button onClick={() => close(false)}>Anuluj</Button>
            <Button
              variant={dialog?.danger ? "danger" : "primary"}
              onClick={() => close(true)}
            >
              {dialog?.confirmLabel ?? "Potwierdź"}
            </Button>
          </div>
        </Modal>
      </ConfirmContext.Provider>
    </ToastContext.Provider>
  );
}
