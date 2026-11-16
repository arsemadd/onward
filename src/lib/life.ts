import { addDays, parseDate } from "./dates";
import { habitDone, habitsDueOn } from "./engine";
import type { DB, Habit, LifeArea } from "./types";

export interface LifeActivity {
  type: string;
  unit: "min" | "hours" | "none";
}

export const LIFE_AREAS: { area: LifeArea; label: string; short: string; activities: LifeActivity[]; placeholder: string }[] = [
  {
    area: "spiritual",
    label: "Spiritual life",
    short: "Spiritual",
    placeholder: "Passage, insight or prayer focus…",
    activities: [
      { type: "Bible reading", unit: "min" },
      { type: "Prayer", unit: "min" },
      { type: "Church", unit: "min" },
      { type: "Study notes", unit: "min" },
      { type: "Reflection", unit: "min" },
    ],
  },
  {
    area: "health",
    label: "Physical health",
    short: "Health",
    placeholder: "Exercises, meal, how you felt…",
    activities: [
      { type: "Workout", unit: "min" },
      { type: "Walk", unit: "min" },
      { type: "Sleep", unit: "hours" },
      { type: "Cooking", unit: "min" },
      { type: "Nutrition", unit: "none" },
    ],
  },
  {
    area: "relationships",
    label: "Relationships & experiences",
    short: "People",
    placeholder: "Who, where, what you did…",
    activities: [
      { type: "Friend meeting", unit: "min" },
      { type: "Family time", unit: "min" },
      { type: "Church community", unit: "min" },
      { type: "Event", unit: "min" },
      { type: "Experience", unit: "min" },
    ],
  },
];

/** The routine a log entry fulfils, e.g. "Workout" → "Gym", "Bible reading" → "Bible reading". */
export function habitForLog(db: DB, area: LifeArea, type: string, date: string): Habit | undefined {
  const words = type.toLowerCase().split(" ").filter((w) => w.length > 3);
  return habitsDueOn(db, date).find(
    (h) =>
      h.area === area &&
      (words.some((w) => h.title.toLowerCase().includes(w.slice(0, 5))) ||
        (type === "Workout" && /gym|workout|exercise|run/i.test(h.title)) ||
        ((type === "Friend meeting" || type === "Family time") && /friend|family/i.test(h.title))),
  );
}

/** Consecutive due days completed, counting back from today (today only counts once done). */
export function streak(db: DB, habit: Habit, today: string): number {
  let n = 0;
  for (let i = 0; i < 365; i++) {
    const d = addDays(today, -i);
    if (habit.startDate && d < habit.startDate) break;
    if (!habit.days.includes(parseDate(d).getDay())) continue;
    if (habitDone(db, habit.id, d)) n++;
    else if (d !== today) break;
  }
  return n;
}
