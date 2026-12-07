import { isFieldId } from "./types";
import type { FieldErrors, FieldId, ProcessingIssue, ProcessingReport } from "./types";

const shortLabels: Record<FieldId, string> = {
  country: "страна", startDate: "начало поездки", endDate: "окончание поездки",
  submissionCity: "город подачи", surname: "фамилия", givenNames: "имя",
  birthDate: "дата рождения", passportNumber: "номер загранпаспорта",
  passportExpiry: "срок загранпаспорта", occupation: "занятость", accommodation: "проживание",
};
function plural(n: number, one: string, few: string, many: string): string {
  const last = n % 10, teen = n % 100;
  return teen >= 11 && teen <= 14 ? many : last === 1 ? one : last >= 2 && last <= 4 ? few : many;
}
export function processingSummary(report: ProcessingReport | null, validation: FieldErrors = {}): string {
  const validationFields = Object.entries(validation).flatMap(([key, value]) => value && isFieldId(key) ? [key] : []);
  if (!report) return validationFields.length
    ? `Уточните: ${validationFields.map((key) => shortLabels[key]).join(", ")}` : "Новых изменений нет";
  if (report.status === "processing") return "Читаем документ…";
  if (report.status === "waiting-model") return "Страница прочитана · подключите модель или заполните поля";
  if (report.status === "cancelled") return "Автозаполнение отменено · продолжайте вручную";
  if (report.intent === "question") return "Поля не изменялись";
  if (report.intent === "unclear") return "Уточните, что хотите сообщить";
  const errors = report.issues.filter((issue) => issue.severity === "error");
  const errorFields = [...new Set([...errors.flatMap((issue) => issue.field && isFieldId(issue.field) ? [issue.field] : []), ...validationFields])];
  const parts: string[] = [];
  if (report.filled.length) parts.push(`Заполнено ${report.filled.length} ${plural(report.filled.length, "поле", "поля", "полей")}`);
  if (report.review.length) parts.push(`${report.review.length} ${plural(report.review.length, "изменение", "изменения", "изменений")} на сверке`);
  if (errorFields.length) parts.push(errorFields.length <= 2
    ? `Уточните: ${errorFields.map((key) => shortLabels[key]).join(", ")}`
    : `Уточните ${errorFields.length} ${plural(errorFields.length, "поле", "поля", "полей")}`);
  else if (errors.length || report.status === "error") parts.push("Не всё удалось обработать");
  if (!parts.length) return report.metaChanges.length ? "Параметры поездки обновлены" : "Новых изменений нет";
  if (report.filled.length && !report.review.length && !errors.length && !errorFields.length) parts.push("сверьте перед «Далее»");
  return parts.join(" · ");
}
export function fieldIssues(report: ProcessingReport | null, key: FieldId): ProcessingIssue[] {
  return report?.issues.filter((issue) => issue.field === key) || [];
}
export function issueHint(issue: ProcessingIssue): string {
  return issue.hint || issue.message;
}
