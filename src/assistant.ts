import { z } from "zod";
import { resolveTripDates } from "./trip-dates";
import { groundedOcrName } from "./ocr-name";
import {
  aliases,
  fieldMap,
  fields,
  initialDraft,
  normalizeFieldValue,
  proposalsFromModel,
  validateField,
} from "./draft";
import {
  activeField,
  fieldStep,
  help,
  keysForStep,
  steps,
  stepKeys,
  passportKeys,
  visibleField,
} from "./flow";
import { countries, isCountryId } from "./data";
import { getRequirements, requirementsCatalogue } from "./requirements";
import { isFieldId, isRecord } from "./types";
import type {
  AssistantInput,
  AssistantIntent,
  AssistantContext,
  AssistantAnalysis,
  ProcessingReport,
  ProcessingIssue,
  FlowState,
  FieldId,
  Proposal,
  StepIndex,
} from "./types";

const intentSchema = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value;
    const normalized = value.trim().toLowerCase();
    const protocolAliases: Record<string, string> = {
      data: "fill",
      update: "fill",
      statement: "fill",
      provide: "fill",
      ask: "question",
      both: "mixed",
      unknown: "unclear",
    };
    return protocolAliases[normalized] || normalized;
  },
  z.enum(["question", "fill", "mixed", "unclear"]),
);
const objectSchema = z.object({}).catchall(z.unknown());
const fieldValueSchema = z.string().max(500);
const reserved = new Set([
  "intent",
  "questionField",
  "error",
  "submissionCitySource",
  "evidence",
  "targetFields",
  "tripDuration",
]);
export const validationHints: Record<FieldId, string> = {
  country: "Только jp — туристическая поездка в Японию; направление фиксировано.",
  startDate:
    "Корректная дата YYYY-MM-DD, не в прошлом; начало не позже окончания.",
  endDate: "Корректная дата YYYY-MM-DD, не раньше начала.",
  submissionCity: "Только Москва или Санкт-Петербург; можно оставить неизвестным.",
  surname: "Латиница, пробел, дефис/апостроф; точное написание из паспорта.",
  givenNames: "Латиница, пробел, дефис/апостроф; не переводить русское имя.",
  birthDate: "Корректная дата YYYY-MM-DD, не в будущем.",
  passportNumber: "В прототипе: 3–20 латинских букв/цифр без пробелов.",
  passportExpiry: "Корректная дата YYYY-MM-DD; не путать с датами поездки.",
  occupation: "Один код STUDENT, EMPLOYED, SELF-EMPLOYED, UNEMPLOYED, RETIRED, OTHER; без выдуманного работодателя.",
  accommodation:
    "Известные сведения до 500 символов, план не выдавать за бронь.",
};
export function detectIntent(text: string): AssistantIntent {
  if (
    /не\s+(?:меняй|заполняй|вноси)|do not (?:fill|change)|don't (?:fill|change)/i.test(
      text,
    )
  )
    return "question";
  if (
    /^(?:номер паспорта|город подачи|дата рождения|фамилия|имя|занятость|проживание|срок действия паспорта)[.!]?$/i.test(
      text.trim(),
    )
  )
    return "question";
  const asks =
    /[?？]|(?:^|[.!]\s+)(?:что|как|зачем|почему|где|когда|какой|какая|какие|можно|нужно|надо|обязательно|объясни|поясни|подскажи)(?:\s|[.,?]|$)|не понимаю|не знаю (?:что|как|где|куда)|что значит|как заполнить|хочу (?:узнать|понять|спросить)|^(?:what|why|how|where|when|can|could|should|do i|is |are )/i.test(
      text,
    );
  const facts =
    /(?:фамилия|surname|given names?|first name|номер паспорта|passport number|дата рождения|date of birth|passport expiry|начало поездки|окончание поездки)\s*[:=]\s*\S|(?:^|[.!]\s*)(?:я\s+)?(?:еду|планирую\s+поездку|возвращаюсь|измени|исправь|выбери|запиши|укажи\s+(?:страну|дату)|set\s+(?:country|date)|change\s+)|хочу\s+(?:(?:получить|оформить)\s+)?(?:туристическую\s+)?визу|хочу\s+(?:поехать\s+)?(?:в|во)\s+/i.test(
      text,
    );
  if (
    asks ||
    /^(?:требования|документы (?:для|на)|правила|список документов|помоги понять)/i.test(
      text,
    )
  )
    return facts ? "mixed" : "question";
  if (facts || text.trim().split(/\s+/).length <= 6) return "fill";
  return "unclear";
}
export function emptyReport(
  intent: AssistantIntent,
  source: AssistantInput["source"],
  engine: string,
  step: StepIndex,
): ProcessingReport {
  return {
    intent,
    source,
    engine,
    step,
    status: "done",
    issues: [],
    missing: [],
    filled: [],
    review: [],
    unchanged: [],
    metaChanges: [],
  };
}
export function buildContext(
  state: FlowState,
  source: AssistantInput["source"],
  rules: Proposal[],
): AssistantContext {
  const currentFields =
    source === "OCR"
      ? keysForStep[1]
      : state.goal === "list" && state.step === 2
        ? []
        : [...new Set(["submissionCity" as const,...stepKeys(state)])];
  const allowedFields =
    source === "OCR"
      ? state.goal === "list"
        ? []
        : [...keysForStep[1]]
      : [...new Set([...currentFields, ...rules.map((p) => p.field)])];
  const visible = new Set<FieldId>(currentFields.filter(key=>visibleField(key,state.step)));
  return {
    step: state.step,
    stepTitle: steps[state.step].title,
    stepDescription: steps[state.step].description,
    goal: state.goal,
    focused:
      state.focused && state.focused !== "period"
        ? state.focused
        : activeField(state),
    timing: state.timing,
    currentFields: [...currentFields],
    allowedFields,
    fields: allowedFields.map((key) => {
      const field = fieldMap[key],
        value = state.draft[key];
      const hiddenDate =
        ["startDate", "endDate"].includes(key) && state.timing.mode !== "exact";
      return {
        key,
        label: field.label,
        type: key === "country" ? "country" : field.type || "text",
        visible: source === "OCR" || visible.has(key),
        value: hiddenDate ? "" : value.value,
        confirmed: !hiddenDate && value.confirmed,
        error:
          state.errors[key] ||
          (value.value ? validateField(key, value.value, state.draft) : ""),
        help: help[key],
        required: key === "country",
        validation: validationHints[key],
      };
    }),
    sharedTrip: {
      country: state.draft.country.value,
      startDate:
        state.timing.mode === "exact" ? state.draft.startDate.value : "",
      endDate: state.timing.mode === "exact" ? state.draft.endDate.value : "",
    },
    capabilities:
      "Подготовка туристической визы в Японию для совершеннолетнего гражданина РФ. Только Москва или Санкт-Петербург. Все этапы доступны сразу по собственным URL; переход не подтверждает данные. Точные даты необязательны, отдельного режима примерного периода нет. Ручные поля Accordion доступны всегда. Единственная загрузка над Accordion, перед личными и паспортными полями, через локальный OCR→LLM предлагает пять поддерживаемых личных/паспортных полей сразу в обе группы; повторно загружать файл не нужно. Остальные группы заполняются вручную, результаты требуют сверки перед PDF. Отдельного этапа персональных данных нет. Билеты и отели пока не импортируются. Один маршрут подготовки, без режима только списка. Официальный PDF заполняется детерминированно и требует сверки; это не подача. Дополнительные графы PDF заполняются отдельными контролами, помощник работает только с перечисленными здесь базовыми полями. На этапе документов показываются задачи сбора без печати/подписи анкеты. В результате — полный чек-лист с общими отметками: сначала сверка и скачивание PDF, затем печать и подпись. Требования задаёт каталог с официальными источниками, не знания модели.",
  };
}
export interface DecisionPacket {
  input: AssistantInput;
  parsed: Record<string, unknown>;
  intent: AssistantIntent;
  issues: ProcessingIssue[];
  questionField: FieldId | null;
  targetFields: FieldId[];
}
export function decideResponse(
  parsed: unknown,
  input: AssistantInput,
): DecisionPacket {
  const raw = objectSchema.parse(parsed);
  const issues: ProcessingIssue[] = [];
  const wrapperKeys = ["providedValues", "providedFields", "values", "fields"];
  const containers = wrapperKeys.filter((key) => raw[key] !== undefined);
  let values: Record<string, unknown> = {};
  if (containers.length) {
    const wrapped = raw[containers[0]];
    if (isRecord(wrapped)) values = wrapped;
    else
      issues.push({
        message:
          "Не удалось разобрать структуру значений, возвращённую моделью. Это ошибка обработки, не вашего ввода.",
        severity: "error",
      });
  }
  const object: Record<string, unknown> = {
    ...Object.fromEntries(
      Object.entries(raw).filter(([key]) => !wrapperKeys.includes(key)),
    ),
    ...values,
    intent: raw.intent,
    questionField: raw.questionField,
    evidence: raw.evidence,
    submissionCitySource: raw.submissionCitySource,
  };
  const checked = intentSchema.safeParse(object.intent);
  if (!checked.success)
    issues.push({
      message:
        "Модель не вернула допустимое намерение. Применена консервативная проверка формулировки.",
      severity: "warning",
    });
  let intent: AssistantIntent = checked.success ? checked.data : input.hint;
  if (input.source === "OCR") intent = "fill";
  else if (input.hint === "question") intent = "question";
  else if (input.hint === "mixed") intent = "mixed";
  else if (!checked.success && input.hint === "fill" && input.rules.length)
    intent = "fill";
  if (!checked.success && input.hint === "unclear") intent = "unclear";
  const questionField =
    typeof object.questionField === "string" && isFieldId(object.questionField)
      ? object.questionField
      : null;
  let targetFields: FieldId[] = Array.isArray(raw.targetFields)
    ? raw.targetFields.filter(
        (key): key is FieldId =>
          typeof key === "string" &&
          isFieldId(key) &&
          input.context.allowedFields.includes(key),
      )
    : [];
  if (input.source === "OCR") targetFields = [...input.context.allowedFields];
  else if (!targetFields.length)
    targetFields =
      input.context.focused &&
      input.context.allowedFields.includes(input.context.focused)
        ? [input.context.focused]
        : [...input.context.allowedFields];
  if (targetFields.some((key) => key === "surname" || key === "givenNames"))
    targetFields = [
      ...new Set([
        ...targetFields,
        ...(["surname", "givenNames"] as const).filter((key) =>
          input.context.allowedFields.includes(key),
        ),
      ]),
    ];
  return { input, parsed: object, intent, issues, questionField, targetFields };
}
export function questionAnalysis(packet: DecisionPacket): AssistantAnalysis {
  const { input, parsed, intent } = packet;
  const report = emptyReport(
    intent,
    input.source,
    "Локальная LLM · LangChain",
    input.context.step,
  );
  report.issues = [...packet.issues];
  if (
    Object.entries(parsed).some(
      ([key, value]) =>
        isFieldId(key) && typeof value === "string" && value.trim(),
    )
  )
    report.issues.push({
      message:
        "В ответе на вопрос были предложены изменения полей. Они не применены: вопрос не является командой заполнения.",
      severity: "warning",
    });
  return { intent, questionField: packet.questionField, proposals: [], report };
}
export function fillingAnalysis(packet: DecisionPacket): AssistantAnalysis {
  const { input, parsed, intent } = packet,
    report = emptyReport(
      intent,
      input.source,
      "Локальная LLM · LangChain",
      input.context.step,
    );
  report.issues = [...packet.issues];
  report.touched = [...new Set([
    ...Object.keys(parsed).filter(isFieldId),
    ...packet.issues.flatMap((issue) => typeof issue.field === "string" && isFieldId(issue.field) ? [issue.field] : []),
  ])];
  const allowed = new Set(input.context.allowedFields);
  const dates = resolveTripDates(parsed, input);
  report.issues.push(...dates.issues);
  const model: Proposal[] = dates.proposals.filter((proposal) => allowed.has(proposal.field));
  for (const [key, value] of Object.entries(parsed)) {
    if (reserved.has(key) || dates.handled.has(key)) continue;
    if (value === null || value === undefined || value === "") continue;
    if (!isFieldId(key)) {
      report.issues.push({
        message:
          "Модель вернула неподдерживаемую часть ответа; она не использована. Это не ошибка вашего ввода.",
        severity: "error",
      });
      continue;
    }
    if (!allowed.has(key)) {
      report.issues.push({
        field: key,
        message:
          "Поле не доступно в текущем контексте. Перейдите к нужному шагу.",
        severity: "error",
      });
      continue;
    }
    const checked = fieldValueSchema.safeParse(value);
    if (!checked.success) {
      report.issues.push({
        field: key,
        message:
          "Ожидалось текстовое значение до 500 символов. Значение не внесено.",
        severity: "error",
      });
      continue;
    }
    const normalizedValue = normalizeFieldValue(key, checked.data);
    const ocrName = input.source === "OCR" ? groundedOcrName(key, normalizedValue, input.text) : null;
    const comparableName = normalizedValue.replace(/\s+/g, " ").toUpperCase();
    if (ocrName && ocrName.value.toUpperCase() !== comparableName) {
      const recovered = ` ${ocrName.value.toUpperCase()} `.includes(` ${comparableName} `);
      const mixed = /[A-Za-z]/.test(normalizedValue) && /\p{Script=Cyrillic}/u.test(normalizedValue);
      report.issues.push({
        field: key,
        message: `Использована исходная латинская строка «${ocrName.value}» вместо ответа модели «${checked.data}». Кириллица не транслитерировалась.`,
        hint: mixed
          ? "Использовано полное латинское написание из документа, без смешения алфавитов. Проверьте все части."
          : recovered
            ? "Латинская строка восстановлена целиком из документа. Проверьте все части имени."
            : "Использована только латинская строка документа; дополнение модели отброшено. Проверьте написание.",
        severity: "warning",
      });
    }
    const proposalValue = ocrName?.value || normalizedValue;
    const known = input.context.fields.find((field) => field.key === key);
    if (known?.value && known.value === proposalValue) {
      model.push({
        field: key,
        value: proposalValue,
        evidence: "Ранее указанное значение, без нового изменения",
        source:
          input.source === "OCR"
            ? "OCR → локальная модель"
            : "Локальная модель",
      });
      continue;
    }
    const grounding = [
      ...(input.history || [])
        .filter((message) => message.role === "user")
        .map((message) => message.text),
      input.text,
    ].join("\n");
    let proof = ocrName ||
      input.rules.find(
        (rule) => rule.field === key && rule.value === normalizedValue,
      ) ||
      proposalsFromModel(JSON.stringify({ [key]: checked.data }), grounding)[0];
    const quoted = isRecord(parsed.evidence) ? parsed.evidence[key] : undefined;
    // A verified, single literal value can survive a model's attempted digit repair.
    // Do not use arbitrary prose or multiple dates as evidence for a replacement.
    if (typeof quoted === "string" && quoted.trim() && grounding.includes(quoted)) {
      const literal = quoted.trim();
      const isDate = fieldMap[key].type === "date" &&
        /^(?:\d{4}-\d{2}-\d{2}|\d{1,2}\s*[.,/]\s*\d{1,2}\s*[.,/]\s*\d{4})$/.test(literal);
      const isNumber = key === "passportNumber" && /^[A-Za-z0-9\s]+$/.test(literal);
      if (isDate || isNumber) {
        const sourceValue = normalizeFieldValue(key, literal);
        if (sourceValue !== normalizedValue) {
          report.issues.push({
            field: key,
            message: `Модель предложила «${checked.data}», изменив исходные символы. Использовано распознанное значение без догадок: «${literal}».`,
            severity: "warning",
          });
        }
        proof = { field: key, value: sourceValue, evidence: quoted, source: "Локальная модель" };
      }
    }
    if (
      !proof &&
      key === "submissionCity" &&
      input.source === "chat" &&
      input.text.trim() &&
      input.text.length <= 500 &&
      checked.data.length <= 100
    ) {
      proof = {
        field: key,
        value: checked.data,
        evidence: typeof quoted === "string" && quoted.trim() && input.text.includes(quoted) ? quoted : input.text,
        source: "Локальная модель · форма названия города",
      };
      report.issues.push({
        field: key,
        message:
          "Название города предложено моделью по исходной фразе; сокращение или падеж могут отличаться. Проверьте соответствие перед «Далее».",
        severity: "warning",
      });
    }
    if (!proof) {
      report.issues.push({
        field: key,
        message: "Предложение модели не найдено в исходном тексте даже после безопасной нормализации. Не внесено, чтобы не подменить исходные данные. Проверьте распознавание или уточните значение.",
        hint: "Значение не найдено в исходном тексте. Уточните или введите вручную.",
        value: checked.data,
        severity: "error",
      });
      continue;
    }
    if (
      fieldMap[key].type === "date" &&
      input.rules.some(
        (rule) =>
          fieldMap[rule.field].type === "date" &&
          rule.value === proof.value &&
          rule.field !== key,
      )
    ) {
      report.issues.push({
        field: key,
        message:
          "Модель отнесла явно подписанную дату к другому полю. Используется подпись из ввода.",
        severity: "warning",
      });
      continue;
    }
    model.push({
      ...proof,
      source:
        input.source === "OCR" ? "OCR → локальная модель" : "Локальная модель",
    });
  }
  const preferredRules = input.rules.filter(
    (rule) =>
      allowed.has(rule.field) &&
      (rule.rule !== "context" || !model.some((p) => p.field === rule.field)),
  );
  const combined = [
    ...new Map([...model, ...preferredRules].map((p) => [p.field, p])).values(),
  ];
  const draft = initialDraft(null);
  for (const field of input.context.fields)
    draft[field.key] = { ...draft[field.key], value: field.value };
  for (const key of ["country", "startDate", "endDate"] as const)
    draft[key] = { ...draft[key], value: input.context.sharedTrip[key] };
  for (const proposal of combined)
    draft[proposal.field] = { ...draft[proposal.field], value: proposal.value };
  for (const p of model) {
    if (
      input.rules.some(
        (rule) => rule.field === p.field && rule.value !== p.value,
      )
    ) {
      const error = validateField(p.field, p.value, draft);
      if (error)
        report.issues.push({
          field: p.field,
          message: `Предложение модели отклонено: ${error} Использован разбор явного ввода.`,
          value: p.value,
          severity: "warning",
        });
    }
  }
  const proposals = combined.filter((p) => {
    const error = validateField(p.field, p.value, draft);
    if (error)
      report.issues.push({
        field: p.field,
        message: `${input.source === "OCR" ? "Распознано" : "Получено"}: «${p.evidence}». Не внесено: ${error}`,
        hint: p.evidence.length <= 60 ? `Распознано «${p.evidence}». ${error}` : error,
        value: p.evidence,
        severity: "error",
      });
    return !error;
  });
  report.missing = input.context.currentFields.filter(
    (key) =>
      !input.context.fields.find((f) => f.key === key)?.value &&
      !proposals.some((p) => p.field === key) &&
      !(
        input.context.timing.mode !== "exact" &&
        ["startDate", "endDate"].includes(key)
      ),
  );
  if (!proposals.length && !input.hasMetaChange)
    report.issues.push({
      message:
        "Новых значений для заполнения не найдено. Известное не выдумывалось и не перезаписывалось.",
      severity: input.source === "OCR" ? "error" : "warning",
    });
  return { intent, questionField: packet.questionField, proposals, report };
}
export function analyzeWithoutModel(input: AssistantInput): AssistantAnalysis {
  const packet: DecisionPacket = {
    input,
    parsed: { intent: input.hint },
    intent: input.hint,
    issues: [],
    questionField: null,
    targetFields: [...input.context.allowedFields],
  };
  const output =
    input.hint === "question" || input.hint === "unclear"
      ? questionAnalysis(packet)
      : fillingAnalysis(packet);
  output.report.engine = "Простой разбор и подсказки · без LLM";
  output.report.method = "rules";
  return output;
}
const questionMatchers: [FieldId, RegExp][] = [
  [
    "passportExpiry",
    /срок.*паспорт|действител.*паспорт|паспорт.*действител|expiry/i,
  ],
  ["passportNumber", /номер.*паспорт|паспорт.*номер|passport number/i],
  ["birthDate", /рождени|birth/i],
  ["submissionCity", /город|место подачи|визовый центр|submission/i],
  ["surname", /фамили|surname/i],
  ["givenNames", /имя|имена|given name|first name/i],
  ["startDate", /начало|вылет|start date/i],
  ["endDate", /окончан|возвращ|end date/i],
  ["accommodation", /прожив|отел|гостиниц|брон|accommodation/i],
  ["occupation", /работ|занятост|професс|occupation/i],
  ["country", /стран|направлен|country/i],
];
export function answerQuestion(
  text: string,
  state: FlowState,
  modelField: FieldId | null,
  requirementPack?: ReturnType<typeof getRequirements> | null,
): string {
  const explicit = questionMatchers.find(([, regex]) => regex.test(text))?.[0];
  const field =
    explicit ||
    modelField ||
    (state.focused && state.focused !== "period"
      ? state.focused
      : activeField(state));
  if (!explicit && /фото|загруз|скан|распозна|ocr|паспорт/i.test(text))
    return "Фото необязательно: оно помогает не перепечатывать паспортные сведения для визовой анкеты. Обработка на устройстве, данные нужно сверить. Можно заполнить контролами или пока пропустить личные сведения для просмотра требований.";
  if (
    (!explicit || /доход|финанс|нуж.*справк|требу.*справк/i.test(text)) &&
    /виз|консуль|посольств|сбор|срок рассмотрения|документ.*нуж|нуж.*документ|доход|финанс|нуж.*справк|требу.*справк/i.test(
      text,
    )
  ) {
    const mentioned = Object.entries(aliases).find(([, regex]) =>
        regex.test(text),
      )?.[0],
      selected = state.draft.country.value;
    const country = isCountryId(selected)
      ? selected
      : mentioned && isCountryId(mentioned)
        ? mentioned
        : null;
    if (!country) return "Укажите страну и город подачи — покажу конкретный собранный перечень. Паспорт для списка не нужен.";
    const pack = requirementPack || getRequirements(country, state.draft.submissionCity.value);
    if (!pack.route) return `Для ${state.draft.submissionCity.value || "неуказанного города"} перечень ещё не собран. Сейчас покрыты: ${pack.supportedCities.join(", ")}. Укажите подходящий город в шаге «Поездка»; московский список не применяю к другим городам.`;
    return `${pack.route.label}. Проверено ${requirementsCatalogue.checkedAt}.${pack.stale ? " Срок проверки истёк, актуальность не подтверждена." : ""} ${pack.route.eligibility}\n${pack.items.map((item) => `• ${item.condition ? `Если: ${item.condition}. ` : ""}${item.title}: ${item.description}`).join("\n")}\n${pack.route.gaps.join(" ")}\nИсточники и условия каждого пункта — рядом с ним в шаге «Подготовка документов». Приложение не отправляет заявление.`;
  }
  if (field) {
    const value = state.draft[field];
    const error =
      state.errors[field] ||
      (value.value ? validateField(field, value.value, state.draft) : "");
    const validation = fieldMap[field].type === "date" ? validationHints[field].replace("YYYY-MM-DD", "ДД.ММ.ГГГГ") : validationHints[field];
    return `${fieldMap[field].label}: ${help[field]} ${validation}${value.value ? " Поле уже заполнено; новое значение не требуется, если вы не хотите его изменить." : ""}${error ? ` Ошибка в текущем значении: ${error}` : ""}`;
  }
  return `${steps[state.step].description} Вопрос не изменяет форму. Уточните, о каком поле или действии хотите узнать.`;
}
