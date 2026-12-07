import { countries, isCountryId, countryName } from "./data";
import type { ChecklistItem } from "./data";
import { isFieldId, isRecord } from "./types";
import type {
  FieldMeta,
  FieldId,
  Draft,
  Proposal,
  Trip,
  CountryId,
} from "./types";
import { validDate, today } from "./storage";
export const fields: readonly FieldMeta[] = [
  {
    key: "country",
    label: "Страна поездки",
    question: "Направление — Япония, туристическая поездка.",
    group: "Поездка",
  },
  {
    key: "startDate",
    label: "Начало поездки",
    type: "date",
    question: "Если знаете точную дату начала, укажите её с годом. Иначе можно оставить даты пустыми и сразу открыть список документов.",
    group: "Поездка",
  },
  {
    key: "endDate",
    label: "Окончание поездки",
    type: "date",
    question: "Если знаете точную дату возвращения, укажите её с годом. Неизвестную дату можно оставить пустой.",
    group: "Поездка",
  },
  {
    key: "submissionCity",
    label: "Город подачи",
    question: "Где подаёте документы: Москва или Санкт-Петербург?",
    group: "Поездка",
  },
  {
    key: "surname",
    label: "Фамилия латиницей",
    question: "Как написана фамилия латиницей в паспорте?",
    group: "Заявитель",
  },
  {
    key: "givenNames",
    label: "Имя / имена латиницей",
    question: "Как написаны имя и имена латиницей в паспорте?",
    group: "Заявитель",
  },
  {
    key: "birthDate",
    label: "Дата рождения",
    type: "date",
    question: "Укажите дату рождения или выберите её календарём.",
    group: "Заявитель",
  },
  {
    key: "passportNumber",
    label: "Номер загранпаспорта",
    question: "Укажите номер загранпаспорта без пробелов.",
    group: "Заявитель",
  },
  {
    key: "passportExpiry",
    label: "Паспорт действителен до",
    type: "date",
    question: "До какой даты действителен загранпаспорт?",
    group: "Заявитель",
  },
  {
    key: "occupation",
    label: "Род занятости",
    question: "Укажите вашу занятость. Неизвестное можно оставить пустым.",
    group: "Дополнительно",
  },
  {
    key: "accommodation",
    label: "Проживание в поездке",
    question:
      "Где планируете остановиться? Укажите только известные сведения, без вымышленных броней.",
    group: "Дополнительно",
  },
];
export const fieldMap = Object.fromEntries(
  fields.map((field) => [field.key, field]),
) as Record<FieldId, FieldMeta>;
export function initialDraft(
  trip: (Pick<Trip, "country" | "startDate" | "endDate"> & Partial<Pick<Trip, "submissionCity">>) | null | undefined,
): Draft {
  return Object.fromEntries(
    fields.map(({ key }) => {
      const compatible = trip?.country === "jp";
      const value = key === "country" ? "jp" :
        compatible && (key === "startDate" || key === "endDate" || key === "submissionCity")
          ? (key === "submissionCity" && !["Москва", "Санкт-Петербург"].includes(trip?.submissionCity || "") ? "" : trip?.[key] || "") : "";
      return [
        key,
        {
          value,
          confirmed: Boolean(value),
          source: key === "country" ? "Туристическая поездка в Японию" : value ? "Сохранённая поездка" : "",
          evidence: "",
        },
      ];
    }),
  ) as Draft;
}
export function validateField(
  key: FieldId,
  value: string,
  draft: Draft,
): string {
  const field = fieldMap[key];
  if (!field) return "Неизвестное поле.";
  if (typeof value !== "string" || !value.trim())
    return "Заполните поле или оставьте неподтверждённым.";
  if (value.length > 500) return "Не больше 500 символов.";
  if (key === "country" && value !== "jp")
    return "Поддерживается только туристическая поездка в Японию.";
  if (key === "submissionCity" && !["Москва", "Санкт-Петербург"].includes(value))
    return "Выберите Москву или Санкт-Петербург.";
  if (key === "occupation" && !["STUDENT", "EMPLOYED", "SELF-EMPLOYED", "UNEMPLOYED", "RETIRED", "OTHER"].includes(value))
    return "Выберите род занятости; подробности укажите в полях анкеты.";
  if (field.type === "date" && value.startsWith("0000-"))
    return "Год 0000 недопустим. Уточните год по документу.";
  if (field.type === "date" && !validDate(value))
    return "Укажите корректную календарную дату.";
  if (key === "startDate" && value < today())
    return "Начало поездки не может быть в прошлом.";
  const start = key === "startDate" ? value : draft.startDate.value;
  const end = key === "endDate" ? value : draft.endDate.value;
  if (
    ["startDate", "endDate"].includes(key) &&
    validDate(start) &&
    validDate(end) &&
    end < start
  )
    return "Окончание раньше начала поездки.";
  if (key === "birthDate" && value > today())
    return "Дата рождения не может быть в будущем.";
  if (key === "birthDate" && value > `${Number(today().slice(0,4))-18}${today().slice(4)}`)
    return "Этот сценарий предназначен для заявителей от 18 лет.";
  if (key === "passportExpiry" && value < today()) return "Срок действия паспорта уже истёк.";
  if (["surname", "givenNames"].includes(key) && !/[A-Za-z]/.test(value))
    return "Введите латиницей, как в паспорте. Автоперевода нет.";
  if (["surname", "givenNames"].includes(key) && !/^[A-Za-z '\-]+$/.test(value))
    return "Допустимы латинские буквы, пробел, дефис и апостроф.";
  if (key === "passportNumber" && !/^[A-Z0-9]{3,20}$/i.test(value))
    return "От 3 до 20 латинских букв/цифр, без пробелов.";
  return "";
}
export function nextQuestion(draft: Draft): string {
  return (
    fields.find(
      ({ key }) =>
        !draft[key].confirmed || validateField(key, draft[key].value, draft),
    )?.question ||
    "Базовые сведения подтверждены. Проверьте сводку и официальный список документов для вашего места подачи."
  );
}
export const aliases: Record<CountryId, RegExp> = {
  jp: /япони|japan/i,
  it: /итали|italy|italia/i,
  fr: /франц|france/i,
};
const months =
  "январ феврал март апрел ма июн июл август сентябр октябр ноябр декабр".split(
    " ",
  );
export function parseMessage(
  text: string,
  draft: Draft,
  context: { keys?: readonly FieldId[]; focused?: FieldId | null } = {},
): Proposal[] {
  const keys = context.keys || fields.map((field) => field.key);
  const nextInputField = () =>
    context.focused && keys.includes(context.focused)
      ? fieldMap[context.focused]
      : keys
          .map((key) => fieldMap[key])
          .find(
            (field) =>
              !draft[field.key].value ||
              validateField(field.key, draft[field.key].value, draft),
          );
  // A named correction must never become an answer to a different contextual question.
  const namesField = /(?:фамили|имя|имена|surname|given names?|first name|номер\s+(?:загран)?паспорта|passport number|дата рождения|birth date|date of birth|срок действия|действителен до|passport expiry|expiry date|начало поездки|окончание поездки|trip start|trip end|страна|country|город подачи|submission city|занятость|occupation|проживание|accommodation)/i.test(text);
  const result: Proposal[] = [];
  const add = (
    field: FieldId,
    value: string,
    evidence = text,
    rule: Proposal["rule"] = "explicit",
  ) => {
    if (value)
      result.push({ field, value, evidence, source: "Пошаговый разбор", rule });
  };
  if (/(?:^|\s)(?:студент(?:ка)?|student)(?:[.!\s]|$)/i.test(text)) add("occupation", "STUDENT");
  const cityLabel = text.match(/(?:город подачи|submission city)\s*[:=]\s*(Москва|Санкт-Петербург)(?=$|[.,;\s])/i);
  if (cityLabel) add("submissionCity", /^москва$/i.test(cityLabel[1]) ? "Москва" : "Санкт-Петербург", cityLabel[0]);
  const countryMatches = Object.entries(aliases).filter(([, regex]) =>
    regex.test(text),
  );
  if (countryMatches.length === 1) add("country", countryMatches[0][0]);
  const iso = [...text.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)].map(
    (match) => match[0],
  );
  const dateLabels: [FieldId, RegExp][] = [
    [
      "birthDate",
      /(?:дата рождения|date of birth|birth date)\s*[:=]\s*(\d{4}-\d{2}-\d{2})/i,
    ],
    [
      "passportExpiry",
      /(?:паспорт действителен до|срок действия паспорта|passport expiry|expiry date)\s*[:=]\s*(\d{4}-\d{2}-\d{2})/i,
    ],
    [
      "startDate",
      /(?:начало поездки|trip start)\s*[:=]\s*(\d{4}-\d{2}-\d{2})/i,
    ],
    ["endDate", /(?:окончание поездки|trip end)\s*[:=]\s*(\d{4}-\d{2}-\d{2})/i],
  ];
  let labeled = false;
  for (const [key, regex] of dateLabels) {
    const match = text.match(regex);
    if (match) {
      add(key, match[1], match[0]);
      labeled = true;
    }
  }
  const range = text.match(
    /с\s*(\d{1,2})\s*по\s*(\d{1,2})\s+([а-яё]+)\s+(\d{4})/i,
  );
  if (!labeled && range) {
    const month = months.findIndex((m) => range[3].toLowerCase().startsWith(m));
    if (month >= 0) {
      add(
        "startDate",
        `${range[4]}-${String(month + 1).padStart(2, "0")}-${range[1].padStart(2, "0")}`,
      );
      add(
        "endDate",
        `${range[4]}-${String(month + 1).padStart(2, "0")}-${range[2].padStart(2, "0")}`,
      );
    }
  } else if (
    !labeled &&
    iso.length >= 2 &&
    (/(?:поезд|trip|from|с\s*\d)/i.test(text) || /^[\d\s\-–—,]+$/.test(text))
  ) {
    add("startDate", iso[0]);
    add("endDate", iso[1]);
  } else if (!labeled && iso.length === 1) {
    const next = namesField ? undefined : nextInputField();
    const key = /возвращ|оконч|обратно/i.test(text)
      ? "endDate"
      : /начал|вылет|уезжа/i.test(text)
        ? "startDate"
        : next?.type === "date"
          ? next.key
          : null;
    if (key) add(key, iso[0]);
  }
  const named: [FieldId, RegExp][] = [
    ["surname", /(?:^|[\s,;])(?:фамилия|surname)(?:\s*[:=]\s*|\s+)([A-Za-z '\-]+)(?=$|[,;\n])/i],
    ["givenNames", /(?:^|[\s,;])(?:имя|given names?|first name)(?:\s*[:=]\s*|\s+)([A-Za-z '\-]+)(?=$|[,;\n])/i],
    [
      "passportNumber",
      /(?:^|[\s,;])(?:номер (?:загран)?паспорта|passport number)(?:\s*[:=]\s*|\s+)([A-Za-z0-9]+)(?=$|[\s,;])/i,
    ],
  ];
  for (const [key, regex] of named) {
    const match = text.match(regex);
    if (match) add(key, match[1].trim());
  }
  if (!result.length && countryMatches.length === 0 && !namesField) {
    const next = nextInputField();
    if (
      next &&
      ["surname", "givenNames", "passportNumber"].includes(next.key) &&
      !validateField(next.key, text.trim(), draft)
    )
      add(next.key, text.trim(), text, "context");
    if (
      next &&
      ["submissionCity", "occupation", "accommodation"].includes(next.key) &&
      text.length <= 500 &&
      (next.key !== "submissionCity" ||
        (text.trim().split(/\s+/).length <= 4 &&
          !/(?:^|\s)(?:я|буду|город|подачи|документы)(?:\s|$)/i.test(text))) &&
      !/[?？\d]|(?:паспорт|родил|возвращ|поезд|birth|passport|expiry|хочу|визу|виза|турист|летом|весной|осенью|зимой|не знаю)/i.test(
        text,
      )
    )
      add(next.key, text.trim(), text, "context");
  }
  return result;
}
/** Formatting only: never repair OCR digits or infer a century. */
export function normalizeFieldValue(field: FieldId, value: string): string {
  const trimmed = value.trim();
  if (field === "passportNumber") return trimmed.replace(/\s+/g, "");
  if (fieldMap[field].type === "date") {
    const date = trimmed.match(/^(\d{1,2})\s*[.,/]\s*(\d{1,2})\s*[.,/]\s*(\d{4})$/);
    if (date) return `${date[3]}-${date[2].padStart(2, "0")}-${date[1].padStart(2, "0")}`;
  }
  return trimmed;
}
export function proposalsFromModel(raw: string, text: string): Proposal[] {
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed)) throw new Error("Некорректный ответ модели.");
  const proposals = Object.entries(parsed).flatMap<Proposal>(
    ([field, rawValue]) => {
      if (!isFieldId(field) || typeof rawValue !== "string" || !rawValue.trim())
        return [];
      const value = normalizeFieldValue(field, rawValue);
      let evidence = "";
      if (field === "country" && isCountryId(value))
        evidence = text.match(aliases[value])?.[0] || "";
      else {
        const literal = text.toLowerCase().includes(rawValue.trim().toLowerCase()) ? rawValue.trim() : value;
        const index = text.toLowerCase().indexOf(literal.toLowerCase());
        if (index >= 0) evidence = text.slice(index, index + literal.length);
        if (!evidence && field === "passportNumber") {
          const candidates = text.match(/\b[A-Za-z0-9]+(?:[ \t]+[A-Za-z0-9]+)*\b/g) || [];
          evidence = candidates.find((part) => normalizeFieldValue(field, part) === value) || "";
        }
        if (!evidence && fieldMap[field].type === "date") {
          // Russian passport dates can be normalized without guessing month/day order.
          const printedDates =
            text.match(/\b\d{1,2}\s*[.,/]\s*\d{1,2}\s*[.,/]\s*\d{4}\b/g) || [];
          evidence = printedDates.find((printed) => normalizeFieldValue(field, printed) === value) || "";
        }
      }
      return evidence
        ? [{ field, value, evidence, source: "Локальная модель" }]
        : [];
    },
  );
  const used = new Set();
  return proposals
    .filter((item) => {
      if (
        !item ||
        !Object.hasOwn(fieldMap, item.field) ||
        used.has(item.field) ||
        typeof item.value !== "string" ||
        typeof item.evidence !== "string" ||
        !item.evidence.trim() ||
        !text.includes(item.evidence) ||
        item.value.length > 500
      )
        return false;
      used.add(item.field);
      return true;
    })
    .map((item) => ({ ...item, source: "Локальная модель" }));
}
export function mergeProposals(
  model: Proposal[],
  rules: Proposal[],
  draft: Draft,
): Proposal[] {
  // A model must not reinterpret an explicitly labelled date as a different date field.
  const safeModel = model.filter(
    (item) =>
      !fieldMap[item.field]?.type ||
      !rules.some(
        (rule) =>
          fieldMap[rule.field]?.type === "date" &&
          rule.value === item.value &&
          rule.field !== item.field,
      ),
  );
  const merged = [
    ...new Map(
      [...safeModel, ...rules].map((item) => [item.field, item]),
    ).values(),
  ];
  const trial = { ...draft };
  for (const item of merged)
    trial[item.field] = { ...draft[item.field], value: item.value };
  return merged.filter(
    (item) =>
      item.source === "Пошаговый разбор" ||
      !validateField(item.field, item.value, trial),
  );
}
export function summaryText(
  draft: Draft,
  country: CountryId | null,
  trip: Trip | null,
  items: ChecklistItem[],
): string {
  const matchedTrip = trip?.country === country ? trip : null;
  const lines = [
    "ВИЗОВЫЙ ПОМОЩНИК — ЧЕРНОВИК СВЕДЕНИЙ",
    "Не официальная анкета. Заявление не подано.",
    "",
    `Направление: ${country ? countries[country].name : "Не выбрано"}`,
    "",
  ];
  for (const field of fields) {
    const state = draft[field.key];
    lines.push(
      `${field.label}: ${state.confirmed && !validateField(field.key, state.value, draft) ? (field.key === "country" ? countryName(state.value) : state.value) : "[не подтверждено / не заполнено]"}`,
    );
  }
  lines.push(
    "",
    `Дата приёма: ${matchedTrip?.appointmentDate || "не указана"}`,
    "",
    "Перечень подготовки для выбранного контекста; полнота зависит от покрытия маршрута:",
  );
  for (const item of items)
    lines.push(
      `${matchedTrip?.checked.includes(item.id) ? "[x]" : "[ ]"} ${item.title}`,
    );
  lines.push(
    "",
    `Официальный ресурс: ${country ? countries[country].url : ""}`,
    "Отметки не означают готовность полного пакета. Условия и источники — рядом с требованиями в приложении.",
  );
  return lines.join("\n");
}
