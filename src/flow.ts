import {
  fields,
  fieldMap,
  initialDraft,
  validateField,
  parseMessage,
} from "./draft";
import type {
  FlowState,
  FlowAction,
  FieldId,
  StepIndex,
  Trip,
  FieldErrors,
  ParsedInput,
  Timing,
  ProcessingReport,
} from "./types";
export const steps = [
  {
    title: "Поездка",
    description:
      "Япония · туризм. Выберите город подачи. Точные даты можно оставить пустыми — все этапы доступны сразу.",
  },
  {
    title: "Загранпаспорт",
    description:
      "Загрузите основную страницу загранпаспорта в пункте документов: OCR и LLM предложат поля для сверки.",
  },
  {
    title: "Подготовка документов",
    description:
      "Загружайте поддерживаемые документы в соответствующих пунктах. Паспорт читается локально OCR+LLM, результат нужно сверить. Билеты и отели пока не импортируются.",
  },
  {
    title: "Проверка и результат",
    description:
      "Проверьте, что уже подготовлено, чего не хватает и какие действия остаются. Это ещё не поданное заявление.",
  },
];
export const keysForStep: [FieldId[], FieldId[], FieldId[], FieldId[]] = [
  ["country", "startDate", "endDate", "submissionCity"],
  ["surname", "givenNames", "birthDate", "passportNumber", "passportExpiry"],
  ["occupation", "accommodation"],
  [],
];
export const passportKeys = keysForStep[1];
export function visibleField(key:FieldId, step:StepIndex): boolean {
  return key === "submissionCity" || keysForStep[step].includes(key) || (step === 2 && passportKeys.includes(key)) || (step === 3 && key === "accommodation");
}
export const fieldStep = Object.fromEntries(
  keysForStep.flatMap((keys, i) => keys.map((key) => [key, i])),
) as Record<FieldId, StepIndex>;
export const processingNotices = {
  filled: "Известные значения внесены в черновик. Проверьте блок перед «Далее».",
  rules: "Значения внесены по простым правилам, без LLM. Проверьте блок перед «Далее».",
  review: "Изменение уже заполненных данных требует сверки.",
  meta: "Параметры шага обновлены.",
  none: "Новых проверяемых значений не найдено.",
  applied: "Изменения применены к черновику. Откройте этап с этими полями, сверьте блок и подтвердите его кнопкой «Далее».",
};
export function initialFlow(trip: Trip | null | undefined): FlowState {
  return {
    draft: initialDraft(trip),
    timing: { mode: "exact", text: "" },
    goal: "prepare",
    step: 0,
    completed: [null, null, null],
    focused: null,
    pending: [],
    errors: {},
    skipped: [],
    revision: 0,
    notice: "",
    report: null,
  };
}
function invalidate(
  state: FlowState,
  from: StepIndex,
  patch: Partial<FlowState>,
): FlowState {
  // Edits invalidate confirmations/results, never the user's current route.
  const step = state.step;
  return {
    ...state,
    ...patch,
    completed: state.completed.map((status, i) => (i < from ? status : null)),
    step,
    revision: state.revision + 1,
  };
}
export function stepKeys(state: FlowState): FieldId[] {
  if (state.goal === "list" && state.step === 2) return [];
  return state.step === 2 ? [...passportKeys,...keysForStep[2]] : state.step === 3 ? [] : keysForStep[state.step];
}
export function activeField(state: FlowState): FieldId | null {
  const keys: FieldId[] = state.step === 2 ? ["submissionCity", ...stepKeys(state)] : stepKeys(state);
  const needs = (key: FieldId) =>
    !state.skipped.includes(key) &&
    (!state.draft[key].value ||
      validateField(key, state.draft[key].value, state.draft));
  if (
    state.focused &&
    state.focused !== "period" &&
    keys.includes(state.focused) &&
    needs(state.focused)
  )
    return state.focused;
  return keys.find(needs) || null;
}
export function question(state: FlowState): string {
  if (state.pending.length)
    return "Проверьте предложенные изменения. Уже принятые значения не меняются без вашей сверки.";
  if (Object.values(state.errors).some(Boolean))
    return "Исправьте отмеченные значения в текущем шаге. Остальные сведения сохранены.";
  if (state.step === 2 && !passportKeys.some(key=>state.draft[key].value)) return "Можно заполнить поля вручную или загрузить загранпаспорт над формой — предложу личные и паспортные сведения для двух блоков.";
  const key = activeField(state);
  if (key) return fieldMap[key].question;
  if (state.step === 0)
    return "Параметры поездки уже указаны. Проверьте их и нажмите «Далее» — даты повторно спрашивать не буду.";
  if (state.step === 1)
    return "Известные данные уже внесены. Проверьте блок и нажмите «Далее». Остальное можно оставить для уточнения.";
  if (state.step === 2)
    return state.goal === "list"
      ? "Паспорт для списка не нужен. Проверьте пункты и перейдите к результату."
      : "Отметьте подготовленное. Оставшиеся пункты будут показаны в результате.";
  return "Здесь доступен PDF анкеты с предпросмотром и оставшиеся действия. Если что-то изменилось, вернитесь к полям — PDF понадобится подготовить заново.";
}
export const help: Record<FieldId, string> = {
  country:
    "Поддерживается туристическая поездка в Японию для совершеннолетнего гражданина РФ, подача в Москве или Санкт-Петербурге.",
  startDate:
    "Укажите точную дату календарём или оставьте пустой. Для просмотра документов даты не нужны; без них PDF останется черновиком. Примерный период не заменяет точные даты.",
  endDate:
    "Это дата окончания поездки, не срок действия визы. Можно указать календарём или сообщением с годом.",
  submissionCity:
    "Выберите Москву или Санкт-Петербург. Конкретный перечень зависит от города; без города доступен только неполный черновик.",
  surname:
    "Нужна латинская фамилия точно как в загранпаспорте. Автоматически переводить её с русского нельзя.",
  givenNames:
    "Введите латинское имя/имена как в паспорте. Подтвердите после сверки с документом.",
  birthDate:
    "Дата рождения нужна для паспортного блока. Она не используется как дата поездки.",
  passportNumber:
    "Номер берётся из загранпаспорта, не из типа документа. Номер внутреннего паспорта РФ не подходит для этого поля.",
  passportExpiry:
    "Это срок действия документа, не дата возвращения. Приложение не подтверждает соответствие паспорта требованиям консульства.",
  occupation:
    "Выберите род занятости, например «Студент». Данные попадут в анкету, а подтверждённые условия определят перечень документов. Доход не выдумывается.",
  accommodation:
    "Укажите только известные сведения о проживании. План не является подтверждённой бронью.",
};
export function validateStep(state: FlowState): FieldErrors {
  const errors: FieldErrors = {};
  if (state.step === 0) {
    if (!state.draft.country.value)
      errors.country = "Выберите страну или сообщите её помощнику.";
  }
  for (const key of stepKeys(state)) {
    const value = state.draft[key].value;
    if (value) {
      const error = validateField(key, value, state.draft);
      if (error && !errors[key]) errors[key] = error;
    }
  }
  return errors;
}
function withoutFieldDiagnostics(report: ProcessingReport | null, key: FieldId): ProcessingReport | null {
  if (!report) return null;
  return {
    ...report,
    issues: report.issues.filter((issue) => issue.field !== key),
    filled: report.filled.filter((item) => item.field !== key),
    review: report.review.filter((item) => item.field !== key),
    unchanged: report.unchanged.filter((field) => field !== key),
    missing: report.missing.filter((field) => field !== key),
  };
}
function mergeDiagnostics(previous: ProcessingReport | null, next: ProcessingReport, touched: Set<string>): ProcessingReport {
  return { ...next, issues: [
    ...(previous?.issues.filter((issue) => issue.field && !touched.has(issue.field)) || []),
    ...next.issues,
  ] };
}
export function flowReducer(state: FlowState, action: FlowAction): FlowState {
  switch (action.type) {
    case "REPORT":
      return { ...state, report: mergeDiagnostics(state.report, action.report,
        new Set([...(action.report.touched || []), ...action.report.issues.flatMap((issue) => issue.field ? [issue.field] : [])])), notice: "" };
    case "PROCESS": {
      if ([...action.proposals, ...(action.parsed?.proposals || [])].some(p => p.field === "country" && p.value !== "jp")) {
        return { ...state, report: { ...action.report, filled: [], review: [], issues: [...action.report.issues, {field:"country",message:"Поддерживается только Япония. Данные сообщения для другой страны не внесены.",severity:"warning"}] }, notice: "Поддерживается только туристическая поездка в Японию; данные сообщения не внесены." };
      }
      if (
        action.report.intent === "question" ||
        action.report.intent === "unclear"
      )
        return flowReducer(state, { type: "REPORT", report: action.report });
      let next = state,
        proposals = action.proposals;
      const report = {
        ...action.report,
        issues: [...action.report.issues],
        metaChanges: [...action.report.metaChanges],
      };
      const timing =
        report.source === "chat" &&
        proposals.some((p) => ["startDate", "endDate"].includes(p.field))
          ? { mode: "exact" as const }
          : action.parsed?.timing || null;
      const goal = action.parsed?.goal;
      const timingChanges =
        timing &&
        JSON.stringify({ ...state.timing, ...timing }) !==
          JSON.stringify(state.timing);
      const goalChanges = goal && goal !== state.goal;
      if (
        state.revision !== action.baseRevision &&
        (timingChanges || goalChanges)
      ) {
        report.issues.push({
          message:
            "Параметры поездки изменены во время обработки. Запоздалые изменения периода/режима не применены.",
          severity: "warning",
        });
        if (timingChanges)
          proposals = proposals.filter(
            (p) => !["startDate", "endDate"].includes(p.field),
          );
      } else {
        if (goalChanges && goal) {
          next = flowReducer(next, { type: "GOAL", goal });
          report.metaChanges.push("Режим подготовки");
        }
        if (timingChanges && timing) {
          next = flowReducer(next, {
            type: "TIMING",
            timing,
            fromSource: true,
          });
          report.metaChanges.push("Период поездки");
        }
      }
      return flowReducer(next, {
        type: "SOURCE",
        proposals,
        base: action.base,
        report,
      });
    }
    case "FOCUS":
      return { ...state, focused: action.key };
    case "NOTICE":
      return { ...state, notice: action.text };
    case "GOAL":
      // One preparation flow; neither chat nor late model metadata changes it.
      return state;
    case "TIMING":
      // Exact date controls are always visible; chat cannot enable a hidden mode.
      return state;
    case "CITY": {
      if (action.value && validateField("submissionCity",action.value,state.draft)) return state;
      if(state.draft.submissionCity.value===action.value && state.draft.submissionCity.confirmed===!!action.value)return state;
      const edited=flowReducer(state,{type:"EDIT",key:"submissionCity",value:action.value});
      return {...edited,revision:edited===state?state.revision+1:edited.revision,draft:{...edited.draft,submissionCity:{...edited.draft.submissionCity,confirmed:!!action.value,source:"Выбран контекст подачи"}},errors:{...edited.errors,submissionCity:""}};
    }
    case "CONFIRM_FIELDS": {
      const keys:FieldId[]=[...new Set(action.keys)].filter(key=>key!=="country" && key!=="submissionCity");
      if(state.pending.some(item=>keys.includes(item.field)))return {...state,notice:"Сначала сверьте предложенные изменения этого документа."};
      const errors:FieldErrors={};
      for(const key of keys)if(state.draft[key].value){const error=validateField(key,state.draft[key].value,state.draft);if(error)errors[key]=error;}
      if(Object.keys(errors).length)return {...state,errors:{...state.errors,...errors},notice:"Исправьте отмеченные значения перед подтверждением."};
      if(!keys.some(key=>state.draft[key].value))return state;
      const draft={...state.draft};
      for(const key of keys)if(draft[key].value)draft[key]={...draft[key],confirmed:true};
      return {...state,draft,errors:{},notice:"Показанные сведения подтверждены. Они будут использованы в анкете.",revision:state.revision+1};
    }
    case "INPUT_ERROR":
      return { ...state, errors: { ...state.errors, [action.key]: action.message } };
    case "EDIT": {
      if (action.key === "country") return state;
      if (
        !fieldMap[action.key] ||
        (state.draft[action.key].value === action.value && !action.touch)
      )
        return state;
      const draft = {
        ...state.draft,
        [action.key]: {
          value: action.value,
          confirmed: false,
          source: "Введено вручную",
          evidence: "",
          editVersion: (state.draft[action.key].editVersion || 0) + 1,
        },
      };
      return invalidate(state, fieldStep[action.key], {
        draft,
        focused: action.key,
        skipped: state.skipped.filter((k) => k !== action.key),
        errors: { ...state.errors, [action.key]: "" },
        report: withoutFieldDiagnostics(state.report, action.key),
        pending: state.pending.filter((p) => p.field !== action.key),
        notice: "",
      });
    }
    case "SOURCE": {
      const report: ProcessingReport | null = action.report
        ? {
            ...action.report,
            issues: [...action.report.issues],
            filled: [],
            review: [],
            unchanged: [],
            metaChanges: [...action.report.metaChanges],
          }
        : null;
      const touched = new Set<string>([
        ...(report?.touched || []),
        ...action.proposals.map((proposal) => proposal.field),
        ...(report?.issues.flatMap((issue) => issue.field ? [issue.field] : []) || []),
      ]);
      if (action.base) {
        for (const key of fields.map((field) => field.key)) {
          if ((action.base[key].editVersion || 0) !== (state.draft[key].editVersion || 0)) {
            touched.delete(key);
            if (report) report.issues = report.issues.filter((issue) => issue.field !== key);
          }
        }
      }
      if (report) report.issues = mergeDiagnostics(state.report, report, touched).issues;
      let draft = { ...state.draft },
        pending = [...state.pending],
        changed: FieldId[] = [],
        stale = 0;
      for (const proposal of action.proposals) {
        if (!fieldMap[proposal.field]) continue;
        if (proposal.field === "country") {
          if (proposal.value !== "jp") report?.issues.push({ field: "country", message: "Поддерживается только Япония; направление не изменено.", severity: "warning" });
          continue;
        }
        if (proposal.field === "submissionCity" && validateField("submissionCity", proposal.value, draft)) {
          report?.issues.push({ field: "submissionCity", message: "Выберите Москву или Санкт-Петербург. Другие города не поддерживаются.", severity: "warning" });
          continue;
        }
        if (state.goal === "list" && fieldStep[proposal.field] !== 0) {
          report?.issues.push({
            field: proposal.field,
            message: "В режиме только списка личные сведения не используются.",
            severity: "warning",
          });
          continue;
        }
        const old = draft[proposal.field];
        if (
          action.base &&
          (action.base[proposal.field]?.editVersion || 0) !==
            (state.draft[proposal.field].editVersion || 0)
        ) {
          stale++;
          report?.issues.push({
            field: proposal.field,
            message: "Не применено: вы изменили поле во время обработки.",
            severity: "warning",
          });
          continue;
        }
        if (old.value === proposal.value) {
          report?.unchanged.push(proposal.field);
          continue;
        }
        if (
          proposal.field === "submissionCity" || old.value || old.confirmed || !visibleField(proposal.field,state.step)
        ) {
          pending = pending.filter((p) => p.field !== proposal.field);
          pending.push({ ...proposal, selected: true });
          report?.review.push(proposal);
        } else {
          draft[proposal.field] = {
            value: proposal.value,
            source: proposal.source,
            evidence: proposal.evidence,
            confirmed: false,
            editVersion: old.editVersion || 0,
          };
          changed.push(proposal.field);
          report?.filled.push(proposal);
        }
      }
      const errors = { ...state.errors };
      for (const key of fields.map((field) => field.key))
        if (touched.has(key)) delete errors[key];
      for (const key of changed) delete errors[key];
      if (report) {
        report.missing = report.missing.filter((key) => !draft[key].value);
        report.status = "done";
      }
      const next = {
        draft,
        pending,
        errors,
        report: report || state.report,
        skipped: state.skipped.filter((k) => !changed.includes(k)),
        notice: stale
          ? "Часть полей изменена во время обработки. Запоздалые предложения к ним не применены."
          : changed.length
            ? report?.method === "rules"
              ? processingNotices.rules
              : processingNotices.filled
            : pending.length
              ? processingNotices.review
              : report?.metaChanges.length
                ? processingNotices.meta
                : processingNotices.none,
      };
      return changed.length
        ? invalidate(
            state,
            Math.min(...changed.map((k) => fieldStep[k])) as StepIndex,
            next,
          )
        : { ...state, ...next };
    }
    case "SELECT_PROPOSAL":
      return {
        ...state,
        pending: state.pending.map((p) =>
          p.field === action.key ? { ...p, selected: action.selected } : p,
        ),
      };
    case "DISMISS_PROPOSALS":
      return {
        ...state,
        pending: action.fields ? state.pending.filter(p=>!action.fields!.includes(p.field)) : [],
        errors: {},
        notice: "Предложения отклонены. Принятые значения не изменены.",
      };
    case "APPLY_PROPOSALS": {
      const selected = state.pending.filter((p) => p.selected && (!action.fields || action.fields.includes(p.field)));
      const remaining = action.fields ? state.pending.filter(p=>!action.fields!.includes(p.field)) : [];
      if (!selected.length) return state;
      const draft = { ...state.draft };
      for (const p of selected)
        draft[p.field] = {
          value: p.value,
          source: p.source,
          evidence: p.evidence,
          confirmed: p.field === "submissionCity",
          editVersion: (draft[p.field].editVersion || 0) + 1,
        };
      const errors: FieldErrors = {};
      for (const p of selected) {
        const error = validateField(p.field, p.value, draft);
        if (error) errors[p.field] = error;
      }
      if (Object.keys(errors).length)
        return {
          ...state,
          errors,
          notice:
            "Снимите отметки с некорректных предложений или отклоните их и исправьте контролами.",
        };
      return invalidate(
        state,
        Math.min(...selected.map((p) => fieldStep[p.field])) as StepIndex,
        {
          draft,
          pending: remaining,
          errors: {},
          report: state.report ? {
            ...state.report,
            filled: [...new Map([...state.report.filled, ...selected].map((item) => [item.field, item])).values()],
            review: state.report.review.filter(p=>remaining.some(item=>item.field===p.field)),
            missing: state.report.missing.filter((key) => !draft[key].value),
          } : null,
          notice: processingNotices.applied,
        },
      );
    }
    case "SKIP_FIELD":
      return {
        ...state,
        skipped: [...new Set([...state.skipped, action.key])],
        focused: null,
        notice: "Оставлено для уточнения. Значение не придумано.",
      };
    case "CLEAR_OCR": {
      const draft = { ...state.draft };
      let changed = false;
      for (const field of fields) {
        const value = draft[field.key];
        if (value.source?.startsWith("OCR") && !value.confirmed) {
          draft[field.key] = {
            value: "",
            confirmed: false,
            source: "",
            evidence: "",
            editVersion: value.editVersion || 0,
          };
          changed = true;
        }
      }
      const pending = state.pending.filter((p) => !p.source?.startsWith("OCR"));
      return changed
        ? invalidate(state, 1, {
            draft,
            pending,
            notice:
              "Неподтверждённые сведения из прежнего распознавания очищены.",
          })
        : { ...state, pending };
    }
    case "NEXT": {
      if (state.step === 3) return state;
      if (state.pending.length)
        return {
          ...state,
          notice: "Сначала примените или отклоните предложенные изменения.",
        };
      const errors = validateStep(state);
      if (Object.keys(errors).length)
        return {
          ...state,
          errors,
          notice: "Чтобы подтвердить этот блок, исправьте отмеченные поля. Другие этапы по-прежнему доступны.",
        };
      const draft = { ...state.draft };
      for (const key of stepKeys(state))
        if (draft[key].value) draft[key] = { ...draft[key], confirmed: true };
      const completed = [...state.completed];
      completed[state.step] = "done";
      if (state.step === 0 && state.goal === "list") completed[1] = "skipped";
      return {
        ...state,
        draft,
        completed,
        step:
          state.step === 0 && state.goal === "list"
            ? 2
            : state.step === 0 ? 2 : 3,
        focused: null,
        errors: {},
        report: null,
        notice: "",
        revision: state.revision + 1,
      };
    }
    case "SKIP_PERSONAL":
      if (state.step !== 1) return state;
      return {
        ...state,
        completed: [state.completed[0], "skipped", null],
        pending: state.pending.filter(
          (proposal) => fieldStep[proposal.field] !== 1,
        ),
        step: 2,
        errors: {},
        report: null,
        focused: null,
        notice:
          "Личные сведения оставлены для уточнения. В результат попадёт только подтверждённое.",
        revision: state.revision + 1,
      };
    case "GO": {
      const target = action.step === 1 ? 2 : action.step;
      if (target === state.step || target < 0 || target > 3 || !Number.isInteger(target))
        return state;
      return { ...state, step: target, focused: null, errors: {}, report: null, notice: "" };
    }
    default:
      return state;
  }
}
export function guidedInput(text: string, state: FlowState): ParsedInput {
  const contextKeys: FieldId[] = state.step === 2 ? ["submissionCity", ...stepKeys(state)] : stepKeys(state);
  const focus =
      state.focused &&
      state.focused !== "period" &&
      contextKeys.includes(state.focused)
        ? state.focused
        : activeField(state);
  const proposals = parseMessage(text, state.draft, {
    keys: contextKeys,
    focused: focus,
  });
  /* Only exact grounded proposals are accepted. Seasons/unknown periods do not
     create a separate mode or inferred calendar dates. */
  return { proposals, timing: null, goal: null };
}
export function canNavigate(_state: FlowState, index: StepIndex): boolean {
  return Number.isInteger(index) && index >= 0 && index <= 3;
}
