"use client";

import { useDB } from "./StoreProvider";
import { cx } from "./ui";
import { addDays, DAY_NAMES, parseDate, uid } from "@/lib/dates";
import { habitDone } from "@/lib/engine";
import type { Habit } from "@/lib/types";

export function useHabitToggle() {
  const { db, upsert } = useDB();
  return (habitId: string, date: string) => {
    const log = db.habitLogs.find((l) => l.habitId === habitId && l.date === date);
    return upsert("habitLogs", log ? { ...log, done: !log.done } : { id: uid(), habitId, date, done: true });
  };
}

/** Seven-day grid for a habit, ending today. */
export function HabitWeek({ habit, end }: { habit: Habit; end: string }) {
  const { db } = useDB();
  const toggle = useHabitToggle();
  const days = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));
  return (
    <div className="flex gap-1">
      {days.map((d) => {
        const dow = parseDate(d).getDay();
        const due = habit.days.includes(dow) && (!habit.startDate || d >= habit.startDate);
        const done = habitDone(db, habit.id, d);
        return (
          <button
            key={d}
            title={`${DAY_NAMES[dow]} ${d}`}
            onClick={() => toggle(habit.id, d)}
            className={cx(
              "h-7 w-7 rounded-md text-[10px] font-medium",
              done ? "bg-success text-white" : due ? "border border-line text-muted hover:border-success" : "bg-surface-2 text-faint",
            )}
          >
            {DAY_NAMES[dow][0]}
          </button>
        );
      })}
    </div>
  );
}
