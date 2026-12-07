import { z } from "zod";
import { allowedRequirementIds } from "./requirements";
import { isRecord } from "./types";
import type { Trip, ThemeSettings, StorageState } from "./types";
export const TRIP_KEY = "visa-helper.trip";
export const THEME_KEY = "visa-helper.settings";
export function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(`${value}T12:00:00Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}
export function today(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function formatDate(value: unknown): string {
  return validDate(value)
    ? new Intl.DateTimeFormat("ru-RU", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${value}T12:00:00Z`))
    : "Уточняется";
}
const dateSchema = z.string().refine(validDate, "Некорректная дата");
const base = {
  country: z.enum(["fr", "it", "jp"]),
  checked: z.array(z.string()),
  appointmentDate: dateSchema.nullable(),
};
const datesAndItems = (data: {
  country: Trip["country"];
  checked: string[];
  startDate: string | null;
  endDate: string | null;
}): boolean =>
  ((data.startDate === null && data.endDate === null) ||
    (validDate(data.startDate) &&
      validDate(data.endDate) &&
      data.endDate >= data.startDate)) &&
  new Set(data.checked).size === data.checked.length &&
  data.checked.every((id) =>
    allowedRequirementIds(data.country).has(id),
  );
const legacySchema = z
  .object({
    ...base,
    schemaVersion: z.literal(1),
    startDate: dateSchema,
    endDate: dateSchema,
  })
  .refine(datesAndItems);
const previousSchema = z
  .object({
    ...base,
    schemaVersion: z.literal(2),
    startDate: dateSchema.nullable(),
    endDate: dateSchema.nullable(),
  })
  .refine(datesAndItems);
const tripSchema = z
  .object({
    ...base,
    schemaVersion: z.literal(3),
    submissionCity: z.string().trim().min(1).max(500).nullable(),
    startDate: dateSchema.nullable(),
    endDate: dateSchema.nullable(),
  })
  .refine(datesAndItems);
const themeSchema = z.object({
  schemaVersion: z.literal(1),
  theme: z.enum(["system", "light", "dark"]),
});
function checklistOnly(trip: Trip): Trip {
  const {schemaVersion, country, submissionCity, checked} = trip;
  return {schemaVersion, country, checked,
    submissionCity: submissionCity === "Москва" || submissionCity === "Санкт-Петербург" ? submissionCity : null,
    startDate: null, endDate: null, appointmentDate: null};
}

export function discardLegacyApplication(): boolean {
  try {
    localStorage.removeItem("visa-helper.application.demo");
    sessionStorage.removeItem("visa-helper.demo-session");
    return true;
  } catch {
    return false;
  }
}

export function load(key: typeof TRIP_KEY): StorageState<Trip>;
export function load(key: typeof THEME_KEY): StorageState<ThemeSettings>;
export function load(
  key: typeof TRIP_KEY | typeof THEME_KEY,
): StorageState<Trip> | StorageState<ThemeSettings> {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return { kind: "ready", data: null };
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return { kind: "corrupt", data: null };
    }
    const trip = key === TRIP_KEY,
      version = trip ? 3 : 1;
    if (
      isRecord(data) &&
      typeof data.schemaVersion === "number" &&
      data.schemaVersion > version
    )
      return { kind: "future", data: null };
    if (!trip) {
      const parsed = themeSchema.safeParse(data);
      return parsed.success
        ? { kind: "ready", data: parsed.data }
        : { kind: "corrupt", data: null };
    }
    if (isRecord(data) && (data.schemaVersion === 1 || data.schemaVersion === 2)) {
      const legacy = (data.schemaVersion === 1 ? legacySchema : previousSchema).safeParse(data);
      if (!legacy.success) return { kind: "corrupt", data: null };
      const migrated = tripSchema.safeParse({
        ...legacy.data,
        schemaVersion: 3,
        submissionCity: null,
      });
      if (!migrated.success) return { kind: "corrupt", data: null };
      const progress = checklistOnly(migrated.data);
      if (!save(TRIP_KEY, progress))
        return { kind: "unavailable", data: progress, migrated: true };
      return { kind: "ready", data: progress, migrated: true };
    }
    const parsed = tripSchema.safeParse(data);
    if (!parsed.success) return { kind: "corrupt", data: null };
    const progress = checklistOnly(parsed.data);
    if (JSON.stringify(progress) !== raw && !save(TRIP_KEY, progress)) {
      return { kind: "unavailable", data: progress };
    }
    return { kind: "ready", data: progress };
  } catch {
    return { kind: "unavailable", data: null };
  }
}
export function save(key: typeof TRIP_KEY, data: Trip): boolean;
export function save(key: typeof THEME_KEY, data: ThemeSettings): boolean;
export function save(key: string, data: Trip | ThemeSettings): boolean {
  try {
    const parsed = key === TRIP_KEY ? tripSchema.safeParse(data)
      : key === THEME_KEY ? themeSchema.safeParse(data) : null;
    if (!parsed?.success) return false;
    localStorage.setItem(key, JSON.stringify("country" in parsed.data ? checklistOnly(parsed.data) : parsed.data));
    return true;
  } catch {
    return false;
  }
}
export function clear(key: typeof TRIP_KEY | typeof THEME_KEY): boolean {
  try {
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
