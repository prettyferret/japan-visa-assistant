import { z } from "zod";
import { calendarDayValues } from "./calendar-numbers";
import { today, validDate } from "./storage";
import { isRecord } from "./types";
import type { AssistantInput, ProcessingIssue, Proposal } from "./types";

const component = z.object({
  day: z.number().int().min(1).max(31),
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(1).max(9999).nullable(),
});
const keys = ["startDate", "endDate"] as const;
// Calendar vocabulary for grounding, not phrase routing or city recognition.
const monthNames = [
  /^(?:январ[ьяе]?|january)$/i, /^(?:феврал[ьяе]?|february)$/i, /^(?:март[ае]?|march)$/i,
  /^(?:апрел[ьяе]?|april)$/i, /^(?:май|мая|мае|may)$/i, /^(?:июн[ьяе]?|june)$/i,
  /^(?:июл[ьяе]?|july)$/i, /^(?:август[ае]?|august)$/i, /^(?:сентябр[ьяе]?|september)$/i,
  /^(?:октябр[ьяе]?|october)$/i, /^(?:ноябр[ьяе]?|november)$/i, /^(?:декабр[ьяе]?|december)$/i,
];
function hasNamedMonth(text: string, month: number): boolean {
  return (text.match(/\p{L}+/gu) || []).some((word) => monthNames[month - 1].test(word));
}
function iso(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
/** Resolve only chat trip dates. Missing years are a user-approved rule, not model facts. */
export function resolveTripDates(
  parsed: Record<string, unknown>,
  input: AssistantInput,
  referenceDate = today(),
): { proposals: Proposal[]; issues: ProcessingIssue[]; handled: Set<string> } {
  const proposals: Proposal[] = [], issues: ProcessingIssue[] = [], handled = new Set<string>();
  if (input.source !== "chat" || input.context.step !== 0) return { proposals, issues, handled };
  const evidence = isRecord(parsed.evidence) ? parsed.evidence : {};
  let start: string | undefined;
  let endHasSource = Boolean(parsed.endDate);
  for (const key of keys) {
    const raw = parsed[key];
    if (!isRecord(raw)) continue; // Explicit ISO strings keep the existing grounded path.
    handled.add(key);
    const result = component.safeParse(raw);
    let quote = evidence[key];
    const sourceDays = calendarDayValues(input.text);
    // Recover a bad model-selected quote only when the whole message has one
    // unambiguous day and explicitly names this month. No digit/year repair.
    if (result.success && sourceDays.length === 1 && sourceDays[0] === result.data.day &&
      hasNamedMonth(input.text, result.data.month) &&
      (typeof quote !== "string" || !input.text.includes(quote) ||
        !calendarDayValues(quote).includes(result.data.day) || !hasNamedMonth(quote, result.data.month))) {
      quote = input.text;
      issues.push({ field: key, message: "День и месяц сопоставлены с полной исходной фразой; проверьте дату перед «Далее».", severity: "warning" });
    }
    const fail = (message: string) => issues.push({ field: key, message, severity: "error" });
    if (!result.success || typeof quote !== "string" || !quote.trim() || !input.text.includes(quote)) {
      fail("Не удалось проверить день и месяц поездки по исходной фразе. Уточните дату или выберите её календарём.");
      continue;
    }
    const { day, month, year } = result.data;
    const numbers = quote.match(/\d+/g)?.map(Number) || [];
    if (!calendarDayValues(quote).includes(day) || !(hasNamedMonth(quote, month) || numbers.includes(month))) {
      // Small models sometimes calculate an end themselves despite instructions.
      // With one source calendar day + a stated duration, discard that invented
      // end and let the checked duration rule calculate it. If two days were
      // actually stated, keep the error rather than overriding an explicit end.
      if (key === "endDate" && parsed.tripDuration !== undefined &&
        calendarDayValues(input.text).length === 1) {
        endHasSource = false;
        continue;
      }
      fail(`В исходной фразе «${quote}» не найдены предложенные день и месяц. Уточните дату.`);
      continue;
    }
    // A year present anywhere in this message must never silently become an inferred year.
    const explicitYears: string[] = input.text.match(/\b\d{4}\b/g) || [];
    if ((year !== null && !explicitYears.includes(String(year))) || (year === null && explicitYears.length)) {
      fail(`Не удалось однозначно сопоставить явно указанный год с датой в «${quote}». Уточните год.`);
      continue;
    }
    let resolvedYear = year ?? Number((key === "endDate" && start ? start : referenceDate).slice(0, 4));
    let value = iso(resolvedYear, month, day);
    if (year === null) {
      const lower = key === "endDate" && start ? start : referenceDate;
      // No rollover for impossible dates (e.g. 31 February); never repair calendar digits.
      if (value < lower) value = iso(++resolvedYear, month, day);
    }
    if (!validDate(value)) {
      fail(`Распознано: «${quote}». Получается ${value} — такой календарной даты нет. Уточните дату.`);
      continue;
    }
    if (key === "startDate") start = value;
    proposals.push({ field: key, value, evidence: quote, source: "Локальная модель · календарное правило" });
    if (year === null) issues.push({
      field: key,
      message: `Год не указан. По правилу ближайшей поездки предложено ${value}. Проверьте дату перед «Далее».`,
      severity: "warning",
    });
  }
  // Ignore hallucinated duration metadata when the message has no duration
  // unit at all. A city-only reply must not create a new date-field error.
  if (parsed.tripDuration !== undefined && !endHasSource &&
    /недел|день|дня|дней|weeks?|days?/iu.test(input.text)) {
    handled.add("tripDuration");
    const duration = z.object({
      count: z.number().int().min(1).max(366),
      unit: z.enum(["days", "weeks"]),
      quote: z.string().min(1).max(500),
    }).safeParse(parsed.tripDuration);
    const fail = (message: string) => issues.push({ field: "endDate", message, severity: "error" });
    if (!duration.success) {
      fail("Не удалось проверить длительность поездки. Укажите число дней или недель либо дату окончания.");
    } else {
      const { count, unit, quote } = duration.data;
      const words = [/^(?:од(?:ин|ну|на)|one)$/i, /^(?:дв[ае]|two)$/i, /^(?:три|three)$/i, /^(?:четыре|four)$/i,
        /^(?:пять|five)$/i, /^(?:шесть|six)$/i, /^(?:семь|seven)$/i, /^(?:восемь|eight)$/i, /^(?:девять|nine)$/i, /^(?:десять|ten)$/i];
      const tokens = quote.match(/\p{L}+/gu) || []; 
      const numbers = quote.match(/\d+/g)?.map(Number) || [];
      const unitFound = unit === "weeks" ? /недел|weeks?/i.test(quote) : /день|дня|дней|days?/i.test(quote);
      const countFound = numbers.length ? numbers.includes(count)
        : (count === 1 && tokens.some((token) => /^(?:неделю|неделя|день|a)$/i.test(token))) ||
          tokens.some((token) => words[count - 1]?.test(token));
      const days = count * (unit === "weeks" ? 7 : 1);
      const begin = proposals.find((p) => p.field === "startDate")?.value ||
        (!handled.has("startDate") ? input.context.sharedTrip.startDate : "");
      if (!input.text.includes(quote) || !unitFound || !countFound || days > 366) {
        fail(`Не удалось проверить длительность «${quote}» по сообщению. Уточните число дней/недель.`);
      } else if (!validDate(begin)) {
        fail("Длительность распознана, но для расчёта окончания нужна корректная дата начала.");
      } else {
        const end = new Date(`${begin}T12:00:00Z`);
        end.setUTCDate(end.getUTCDate() + days - 1);
        const value = end.toISOString().slice(0, 10);
        if (!validDate(value)) fail("Рассчитанная дата окончания вне поддерживаемого календаря. Уточните даты.");
        else {
          handled.add("endDate");
          proposals.push({ field: "endDate", value, evidence: `${begin}; ${quote}`, source: "Локальная модель · расчёт длительности" });
          issues.push({ field: "endDate", message: `По длительности «${quote}» предложено ${value}: ${days} календарных дней, день начала включён. Проверьте перед «Далее».`, severity: "warning" });
        }
      }
    }
  }
  return { proposals, issues, handled };
}
