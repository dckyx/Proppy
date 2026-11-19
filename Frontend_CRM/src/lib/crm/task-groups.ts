/**
 * Grupowanie zadań według terminu i opis terminu dla użytkownika.
 */

import type { BadgeTone } from "@/components/crm/ui";
import { copy, DEFAULT_LOCALE, LOCALE_TAG, type Locale } from "@/lib/i18n";
import type { CrmTask } from "@/lib/crm/tasks";

type TaskGroupKey = "overdue" | "today" | "upcoming" | "nodate" | "done";

const GROUP_LABELS = {
  pl: {
    overdue: "Przeterminowane",
    today: "Na dziś",
    upcoming: "Nadchodzące",
    nodate: "Bez terminu",
    done: "Ukończone",
  },
  en: {
    overdue: "Overdue",
    today: "Today",
    upcoming: "Upcoming",
    nodate: "No due date",
    done: "Done",
  },
};

/** Kolejność wyświetlania grup na liście. */
export function taskGroups(locale: Locale = DEFAULT_LOCALE) {
  const labels = copy(locale, GROUP_LABELS);
  return (["overdue", "today", "upcoming", "nodate", "done"] as const).map(
    (key) => ({ key, label: labels[key] }),
  );
}

/** @deprecated Preferuj taskGroups(locale) */
export const TASK_GROUPS = taskGroups("pl");

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Różnica w dniach kalendarzowych: 0 = dziś, 1 = jutro, -1 = wczoraj. */
function dayDiff(due: Date, now: Date): number {
  const ms = startOfDay(due).getTime() - startOfDay(now).getTime();
  return Math.round(ms / 86_400_000);
}

function taskGroupOf(task: CrmTask, now = new Date()): TaskGroupKey {
  if (task.is_completed) return "done";
  if (!task.due_date) return "nodate";
  const diff = dayDiff(new Date(task.due_date), now);
  if (diff < 0) return "overdue";
  if (diff === 0) return "today";
  return "upcoming";
}

/** Dzieli zadania na grupy; w obrębie grupy sortuje po terminie rosnąco. */
export function groupTasks(tasks: CrmTask[], now = new Date()) {
  const groups: Record<TaskGroupKey, CrmTask[]> = {
    overdue: [],
    today: [],
    upcoming: [],
    nodate: [],
    done: [],
  };
  for (const task of tasks) groups[taskGroupOf(task, now)].push(task);

  const byDue = (a: CrmTask, b: CrmTask) =>
    new Date(a.due_date ?? 0).getTime() - new Date(b.due_date ?? 0).getTime();
  for (const key of Object.keys(groups) as TaskGroupKey[]) {
    groups[key].sort(byDue);
  }
  return groups;
}

const time = (d: Date, locale: Locale) =>
  d.toLocaleTimeString(LOCALE_TAG[locale], {
    hour: "2-digit",
    minute: "2-digit",
  });
const day = (d: Date, locale: Locale) =>
  d.toLocaleDateString(LOCALE_TAG[locale], { day: "numeric", month: "short" });

/** Krótki opis terminu (np. „Dziś, 14:00”) i kolor znacznika. */
export function dueLabel(
  task: CrmTask,
  now = new Date(),
  locale: Locale = DEFAULT_LOCALE,
): { text: string; tone: BadgeTone } | null {
  if (!task.due_date) return null;
  const due = new Date(task.due_date);
  if (Number.isNaN(due.getTime())) return null;

  const t = copy(locale, {
    pl: {
      yesterday: "Wczoraj",
      daysAgo: (n: number) => `${n} dni temu`,
      today: (clock: string) => `Dziś, ${clock}`,
      tomorrow: (clock: string) => `Jutro, ${clock}`,
    },
    en: {
      yesterday: "Yesterday",
      daysAgo: (n: number) => `${n} days ago`,
      today: (clock: string) => `Today, ${clock}`,
      tomorrow: (clock: string) => `Tomorrow, ${clock}`,
    },
  });

  if (task.is_completed)
    return {
      text: `${day(due, locale)}, ${time(due, locale)}`,
      tone: "neutral",
    };

  const diff = dayDiff(due, now);
  if (diff < 0) {
    const days = Math.abs(diff);
    return {
      text: days === 1 ? t.yesterday : t.daysAgo(days),
      tone: "danger",
    };
  }
  if (diff === 0) return { text: t.today(time(due, locale)), tone: "warning" };
  if (diff === 1) return { text: t.tomorrow(time(due, locale)), tone: "info" };
  return { text: `${day(due, locale)}, ${time(due, locale)}`, tone: "neutral" };
}
