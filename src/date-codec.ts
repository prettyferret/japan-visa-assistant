import { dateTimeUtc } from "@gravity-ui/date-utils";
import type { DateTime } from "@gravity-ui/date-utils";
import { validDate } from "./storage";

export const DATE_DISPLAY_FORMAT = "DD.MM.YYYY";
export const cleanDateText = (text: string) => text.replace(/[\u200e\u200f\u2066-\u2069]/g, "").trim();
export function toPickerDate(value: string): DateTime | null {
  if (!validDate(value)) return null;
  // UTC factory + Date input avoids local-time conversion and years 0–99 remapping.
  const date = dateTimeUtc({ input: new Date(`${value}T00:00:00Z`) });
  return date.isValid() && date.format("YYYY-MM-DD") === value ? date : null;
}
export function pickerTextToISO(text: string): string | null {
  const value = cleanDateText(text);
  const match = value.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  const iso = match ? `${match[3]}-${match[2]}-${match[1]}` : value;
  return validDate(iso) ? iso : null;
}
