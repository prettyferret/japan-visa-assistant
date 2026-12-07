import React, {
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  Moon,
  Sun,
  Passport,
  ArrowUp,
  ArrowUpRight,
  Comment,
  Xmark,
} from "@gravity-ui/icons";
import { Button, Select, Checkbox, Provider, TextArea, Modal, TabProvider, TabList, Tab, TabPanel } from "./ui";
import { DateInput } from "./date-input";
import { InfoHelp } from "./InfoHelp";
import { PassportImport } from "./PassportImport";
import { DemoLogin } from "./DemoLogin";
import { readDemoSession, startDemoSession, endDemoSession } from "./mock-auth";
import { loadApplication, restoreApplication, snapshotApplication, saveApplication, deleteApplication } from "./application-storage";
import { ProposalReview } from "./ProposalReview";
import { stagePaths, stageForPath, writeStage, visibleStages } from "./stage-routing";
import { occupations, applicationErrors } from "./application-schema";
import { ApplicationFields } from "./ApplicationFields";
import { ApplicationResult } from "./ApplicationResult";
import {
  countries,
  disclaimer,
  isCountryId,
} from "./data";
import { getRequirements, requirementsCatalogue } from "./requirements";
import { RequirementsContext, RequirementsChecklist } from "./RequirementsChecklist";
import type {
  FlowState,
  FlowAction,
  FieldMeta,
  FieldState,
  FieldId,
  Draft,
  Message,
  AIStatus,
  PendingOcr,
  Trip,
  StepIndex,
  AssistantSource,
  ProcessingReport,
  AssistantInput,
  Proposal,
  ProcessingIssue,
} from "./types";
import type { LocalClient } from "./ai-client";
import { LocalModelError } from "./errors";
import { DEFAULT_MODEL, modelInfo } from "./models";
import type { ModelId } from "./models";
import {
  detectIntent,
  buildContext,
  analyzeWithoutModel,
  answerQuestion,
  emptyReport,
} from "./assistant";
import { ProcessingDetails } from "./ProcessingDetails";
import { ModelPanel } from "./ModelPanel";
import type { ModelCacheUIState } from "./ModelPanel";
import { fieldIssues, issueHint, processingSummary } from "./processing-feedback";
import { TRIP_KEY, THEME_KEY, load, save, clear, validDate } from "./storage";
import {
  fieldMap,
  validateField,
  proposalsFromModel,
  mergeProposals,
} from "./draft";
import {
  steps,
  passportKeys,
  fieldStep,
  flowReducer,
  question,
  help,
  activeField,
  guidedInput,
  validateStep,
  processingNotices,
} from "./flow";
function useMobile() {
  const [mobile, setMobile] = useState(
    () => matchMedia("(max-width:899px)").matches,
  );
  useEffect(() => {
    const m = matchMedia("(max-width:899px)"),
      f = (e: MediaQueryListEvent) => setMobile(e.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return mobile;
}
interface FieldProps {
  field: FieldMeta;
  state: FieldState;
  error?: string;
  issues?: ProcessingIssue[];
  onFormatError: (message: string) => void;
  onDirty: () => void;
  onEdit: (value: string) => void;
  onFocus: () => void;
}
function Field({ field, state, error, issues = [], onEdit, onFormatError, onFocus, onDirty }: FieldProps) {
  const firstError = issues.find((issue) => issue.severity === "error");
  const excerpt = state.value.slice(0, 40);
  const validationProblem = error && field.type === "date" && state.value && !validDate(state.value) && !error.includes(excerpt)
    ? `Введено «${excerpt}». ${error}` : error;
  const problem = validationProblem || (firstError ? issueHint(firstError) : undefined);
  const notes = [...new Set(issues.filter((issue) => issue.severity === "warning").map(issueHint))];
  const description = [problem ? `${field.key}-error` : "", ...notes.map((_, i) => `${field.key}-note-${i}`)].filter(Boolean).join(" ") || undefined;
  return (
    <div className="draft-field" data-confirmed={state.confirmed}>
      <div className="label-with-help">
        <label id={`${field.key}-label`} htmlFor={field.key}>
          {field.label}
        </label>
        <InfoHelp label={field.label} qa={`help-field-${field.key}`}>
          <p>{help[field.key]}</p>
          {["startDate", "endDate"].includes(field.key) && <p>Даты необязательны. В поездке сохраняется подтверждённая пара; при отдельном согласии на сохранение анкеты восстанавливается и одна известная дата. Без обеих дат PDF — черновик.</p>}
          <p>{state.confirmed ? "Подтверждено" : state.value ? "Нужно подтвердить" : "Не заполнено"}.</p><p>{field.key === "submissionCity" ? "Ручной выбор устанавливает общий город подачи, не подтверждая другие сведения. Предложение помощника нужно явно принять." : "Подтвердите показанный блок: переход по ссылке сам по себе поля не подтверждает."}</p>
          <p>{state.source || "Можно заполнить здесь или ответить помощнику"}</p>
          {state.evidence && <blockquote>{state.evidence}</blockquote>}
        </InfoHelp>
      </div>
      {field.key === "country" ? (
        <Select
          id="country"
          aria-labelledby="country-label"
          aria-describedby={description}
          aria-invalid={Boolean(problem)}
          placeholder="Выберите страну"
          value={state.value ? [state.value] : []}
          options={Object.entries(countries).map(([value, item]) => ({
            value,
            content: item.name,
          }))}
          onUpdate={(v) => onEdit(v[0] || "")}
          onFocus={onFocus}
        />
      ) : field.key === "submissionCity" || field.key === "occupation" ? (
        <Select id={field.key} hasClear aria-labelledby={`${field.key}-label`} aria-describedby={description}
          aria-invalid={Boolean(problem)} placeholder="Выберите значение" value={state.value ? [state.value] : []}
          options={(field.key === "submissionCity" ? [["Москва", "Москва"], ["Санкт-Петербург", "Санкт-Петербург"]] : occupations).map(([value, content]) => ({value, content}))}
          onUpdate={v => onEdit(v[0] || "")} onFocus={onFocus} />
      ) : field.type === "date" ? (
        <DateInput id={field.key} label={field.label} value={state.value}
          invalid={Boolean(problem)} describedBy={description} onUpdate={onEdit}
          onFormatError={onFormatError} onFocus={onFocus} onDirty={onDirty} />
      ) : (
        <input
          className="app-native-input"
          id={field.key}
          type={field.type || "text"}
          autoComplete="off"
          value={state.value}
          maxLength={500}
          aria-invalid={Boolean(problem)}
          aria-describedby={description}
          onChange={(e) => onEdit(e.target.value)}
          onFocus={onFocus}
        />
      )}
      {problem && <p role="alert" className="field-error" id={`${field.key}-error`}>{problem}</p>}
      {notes.map((note, i) => <p key={note} className="caption field-note" id={`${field.key}-note-${i}`}>{note}</p>)}
    </div>
  );
}
// Keep the same assistant content on desktop; use Gravity's nested popup/focus handling on mobile.
function HelperContainer({ mobile, ...props }: React.ComponentProps<typeof Modal> & { mobile: boolean }) {
  return mobile ? <Modal {...props} /> : <>{props.children}</>;
}
function Workspace({ onClear, autoLoad = true, cleared = false }: { onClear: () => void; autoLoad?: boolean; cleared?: boolean }) {
  const [clearNotice, setClearNotice] = useState("");
  useEffect(() => {
    if (cleared) setClearNotice("Временный сеанс очищен. Сохранённая анкета не удалена и может восстановиться после перезагрузки.");
  }, [cleared]);
  const [stored, setStored] = useState(() => load(TRIP_KEY)),
    [trip, setTrip] = useState(stored.data);
  const [replaceLegacy, setReplaceLegacy] = useState(false);
  const legacyBlocked = Boolean(stored.data && stored.data.country !== "jp" && !replaceLegacy);
  const [applicationStore,setApplicationStore]=useState(loadApplication);
  const [restored]=useState(()=>restoreApplication(stored.data,cleared?null:applicationStore.data));
  const [rememberApplication,setRememberApplication]=useState(!cleared&&!!applicationStore.data);
  const [saveNotice,setSaveNotice]=useState("");
  const [application, setApplication] = useState(restored.application);
  const [applicationConfirmed, setApplicationConfirmed] = useState(restored.confirmed);
  const [extraErrors, setExtraErrors] = useState<Record<string,string>>({});
  const [studentEligible, setStudentEligible] = useState(restored.studentEligible);
  const [revealPassport,setRevealPassport] = useState(0);
  const [lastOcrText,setLastOcrText] = useState("");
  const ocrEpoch = useRef(0);
  const [flow, rawDispatch] = useReducer(flowReducer, restored.flow, (initial) => ({
    ...initial, step: stageForPath(location.pathname) ?? 0,
  }));
  const flowRef = useRef(flow);
  flowRef.current = flow;
  const applicationSnapshot=snapshotApplication(flow,application,applicationConfirmed,studentEligible);
  const applicationSaveRef=useRef({remember:rememberApplication,snapshot:applicationSnapshot});
  applicationSaveRef.current={remember:rememberApplication,snapshot:applicationSnapshot};
  useEffect(()=>{
    if(!rememberApplication||["corrupt","future"].includes(applicationStore.kind))return;
    const existing=loadApplication();
    if(existing.kind==="future"||existing.kind==="corrupt") {setApplicationStore(existing);return;}
    const ok=saveApplication(applicationSaveRef.current.snapshot);
    setApplicationStore(previous=>previous.kind===(ok?"ready":"unavailable")?previous:{...previous,kind:ok?"ready":"unavailable"});
  },[flow.draft,application,applicationConfirmed,studentEligible,rememberApplication,applicationStore.kind]);
  useEffect(()=>{
    const flush=()=>{
      const value=applicationSaveRef.current;
      if(value.remember&&loadApplication().kind==="ready")saveApplication(value.snapshot);
    };
    window.addEventListener("pagehide",flush);
    return ()=>window.removeEventListener("pagehide",flush);
  },[]);
  function removeSavedApplication() {
    if(!window.confirm("Удалить сохранённую анкету из этого браузера? Поля текущего сеанса, поездка и отметки останутся."))return;
    if(!deleteApplication()){setSaveNotice("Не удалось удалить сохранённую анкету: хранилище недоступно.");return;}
    applicationSaveRef.current.remember=false;
    setRememberApplication(false);setApplicationStore({kind:"ready",data:null});setSaveNotice("Сохранённая анкета удалена. Текущие поля остаются только в памяти вкладки.");
  }
  function dispatch(action: FlowAction) {
    const before = flowRef.current;
    const nextState = flowReducer(before, action);
    if(before.step === 2 && nextState.step !== 2) { ocrEpoch.current++; setPendingOcr(null); }
    flowRef.current = nextState;
    rawDispatch(action);
    writeStage(nextState.step);
  }
  useEffect(() => {
    writeStage(flowRef.current.step, true);
    const onPop = () => {
      const step = stageForPath(location.pathname) ?? 0;
      writeStage(step, true);
      if(flowRef.current.step === 2 && step !== 2) { ocrEpoch.current++; setPendingOcr(null); }
      flowRef.current = flowReducer(flowRef.current, {type:"GO", step});
      rawDispatch({type:"GO", step});
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      text: "Помогу заполнить анкету.",
    },
  ]);
  const [input, setInput] = useState(""),
    [aiState, setAiState] = useState<AIStatus>("off"),
    [selectedModel, setSelectedModel] = useState<ModelId>(DEFAULT_MODEL),
    [aiProgress, setAiProgress] = useState(""),
    [aiPercent, setAiPercent] = useState<number | null>(null),
    [aiError, setAiError] = useState(""),
    [loadOrigin, setLoadOrigin] = useState<"manual" | "cache" | null>(null),
    [cacheState, setCacheState] = useState<ModelCacheUIState>(autoLoad ? "checking" : "paused"),
    [messageBusy, setMessageBusy] = useState(false);
  const [visitedData, setVisitedData] = useState(false),
    [pendingOcr, setPendingOcr] = useState<PendingOcr | null>(null),
    [ocrBusy, setOcrBusy] = useState(false);
  const [appointment, setAppointment] = useState(
      stored.data?.appointmentDate || "",
    ),
    [appointmentError, setAppointmentError] = useState(""),
    [appointmentNotice, setAppointmentNotice] = useState("");
  const [helperOpen, setHelperOpen] = useState(false);
  const pendingTaskRef = useRef(pendingOcr);
  pendingTaskRef.current = pendingOcr;
  const ai = useRef<LocalClient | null>(null),
    alive = useRef(true),
    ocrBase = useRef<Draft | null>(null),
    messagesBox = useRef<HTMLDivElement | null>(null),
    reviewBlock = useRef<HTMLElement | null>(null),
    passportReviewBlock = useRef<HTMLElement | null>(null),
    reviewRequested = useRef(false),
    helperTrigger = useRef<HTMLButtonElement | null>(null),
    composer = useRef<HTMLTextAreaElement | null>(null),
    stepTitle = useRef<HTMLHeadingElement | null>(null),
    navigation = useRef<HTMLElement | null>(null),
    firstStepRender = useRef(true),
    modelLoading = useRef(false),
    cacheProbe = useRef<AbortController | null>(null),
    autoAttempted = useRef(new Set<ModelId>());
  const mobile = useMobile(),
    aiReady = aiState === "ready",
    busy = messageBusy || ocrBusy;
  const country = isCountryId(flow.draft.country.value)
      ? flow.draft.country.value
      : null,
    requirementPack = country ? getRequirements(country, flow.draft.submissionCity.value, undefined,
      flow.draft.occupation.value === "STUDENT" && studentEligible ? "student" : "general", flow.draft.occupation.value) : null,
    items = requirementPack?.items || [];
  const requirementPackRef = useRef(requirementPack);
  requirementPackRef.current = requirementPack;
  const selectedModelInfo = modelInfo(selectedModel);
  const countryConfirmed = Boolean(country && flow.draft.country.confirmed);
  const countryData = country ? countries[country] : undefined;
  const submissionSource = requirementPack?.route
    ? requirementsCatalogue.sources[requirementPack.route.entrySourceId] : null;
  const signature = JSON.stringify({
    revision: flow.revision,
    // Checklist/appointment updates do not change the application PDF.
    trip: trip && {country:trip.country,submissionCity:trip.submissionCity,startDate:trip.startDate,endDate:trip.endDate},
    goal: flow.goal,
    requirements: requirementsCatalogue.revision,
    requirementRoute: requirementPack?.route?.id,
  });

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      ai.current?.dispose();
    };
  }, []);
  useEffect(() => {
    document.title = `${steps[flow.step].title} — Виза в Японию`;
    if (flow.step === 2) setVisitedData(true);
    else setPendingOcr(null);
    if (firstStepRender.current) {
      firstStepRender.current = false;
      if (cleared) stepTitle.current?.focus({ preventScroll: true });
      return;
    }
    setAiError("");
    setAppointmentError("");
    if (!mobile || !helperOpen) {
      stepTitle.current?.focus({ preventScroll: true });
      navigation.current?.scrollIntoView({
        block: "start",
        behavior: "instant",
      });
    }
  }, [flow.step]);
  useEffect(() => {
    // Keep the active URL's tab visible without scrolling the page vertically.
    const list = navigation.current?.querySelector<HTMLElement>('[role="tablist"]');
    if (!list) return;
    const reveal = () => {
      const active = list.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!active) return;
      const bounds = list.getBoundingClientRect(), tab = active.getBoundingClientRect();
      if (tab.left < bounds.left) list.scrollLeft += tab.left - bounds.left;
      else if (tab.right > bounds.right) list.scrollLeft += tab.right - bounds.right;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(list);
    return () => observer.disconnect();
  }, [flow.step]);
  useEffect(() => {
    if (flow.goal === "list") setPendingOcr(null);
  }, [flow.goal]);
  useEffect(()=>{
    if(pendingOcr && flow.step===2)requestAnimationFrame(()=>passportReviewBlock.current?.scrollIntoView({block:"start"}));
  },[pendingOcr,flow.step]);
  useEffect(() => {
    if (messagesBox.current)
      messagesBox.current.scrollTop = messagesBox.current.scrollHeight;
  }, [messages]);
  function append(
    text: string,
    role: Message["role"] = "assistant",
    kind: Message["kind"] = "dialogue",
  ) {
    if (alive.current) setMessages((list) => [...list, { role, text, kind }]);
  }
  function persist(next: Trip) {
    setTrip(next);
    if (legacyBlocked || ["future", "corrupt"].includes(stored.kind)) return;
    const ok = save(TRIP_KEY, next);
    setStored({ kind: ok ? "ready" : "unavailable", data: next });
  }
  useEffect(() => {
    if (legacyBlocked || !countryConfirmed || !country || (!flow.completed[0] && !flow.draft.submissionCity.confirmed)) return;
    const exact = (["startDate", "endDate"] as const).every(
      key => flow.draft[key].confirmed && !validateField(key, flow.draft[key].value, flow.draft),
    );
    const same = trip?.country === country;
    const next: Trip = {
      schemaVersion: 3,
      country,
      submissionCity: flow.draft.submissionCity.confirmed &&
        !validateField("submissionCity", flow.draft.submissionCity.value, flow.draft)
        ? flow.draft.submissionCity.value.trim() : null,
      startDate: flow.completed[0] ? (exact ? flow.draft.startDate.value : null) : same ? trip.startDate : null,
      endDate: flow.completed[0] ? (exact ? flow.draft.endDate.value : null) : same ? trip.endDate : null,
      checked: same ? trip.checked : [],
      appointmentDate: same ? trip.appointmentDate : null,
    };
    if (JSON.stringify(next) !== JSON.stringify(trip)) {
      persist(next);
      if (!same) setAppointment("");
    }
  }, [
    legacyBlocked,
    flow.completed[0],
    flow.draft.country,
    flow.draft.startDate,
    flow.draft.endDate,
    flow.draft.submissionCity,
    flow.timing.mode,
  ]);
  const eligibilityContext=useRef({occupation:flow.draft.occupation.value,city:flow.draft.submissionCity.value});
  useEffect(() => {
    const next={occupation:flow.draft.occupation.value,city:flow.draft.submissionCity.value};
    if(next.occupation!==eligibilityContext.current.occupation||next.city!==eligibilityContext.current.city)setStudentEligible(false);
    eligibilityContext.current=next;
  }, [flow.draft.occupation.value, flow.draft.submissionCity.value]);
  function edit(key: FieldId, value: string) {
    dispatch(key === "submissionCity" ? {type:"CITY",value} : { type: "EDIT", key, value });
  }
  function confirmApplication(): boolean {
    const current=flowRef.current;
    if(current.pending.length){dispatch({type:"NOTICE",text:"Сначала сверьте или отклоните предложенные изменения."});return false;}
    const errors=applicationErrors(application), coreErrors:Partial<Record<FieldId,string>>={};
    if(application.passportIssueDate && current.draft.passportExpiry.value && application.passportIssueDate>current.draft.passportExpiry.value)errors.passportIssueDate="Выдача паспорта позже окончания срока действия.";
    for(const key of [...passportKeys,"occupation","accommodation"] as FieldId[])if(current.draft[key].value){const error=validateField(key,current.draft[key].value,current.draft);if(error)coreErrors[key]=error;}
    setExtraErrors(errors);
    for(const [key,message] of Object.entries(coreErrors))dispatch({type:"INPUT_ERROR",key:key as FieldId,message});
    if(Object.keys(errors).length || Object.keys(coreErrors).length) {
      requestAnimationFrame(()=>document.getElementById(Object.keys(coreErrors)[0] || `application-${Object.keys(errors)[0]}`)?.focus());return false;
    }
    setApplicationConfirmed(true);return true;
  }
  function openApplicationEditor() {
    dispatch({type:"GO",step:2});
    requestAnimationFrame(()=>document.querySelector('.application-fields')?.scrollIntoView({block:"start"}));
  }
  function next() {
    if (busy || legacyBlocked) return;
    const current = flowRef.current;
    if(current.step===2 && !confirmApplication())return;
    const firstError = !current.pending.length
      ? Object.keys(validateStep(current))[0]
      : null;
    dispatch({ type: "NEXT" });
    if (firstError)
      requestAnimationFrame(() => document.getElementById(firstError)?.focus());
    setPendingOcr(null);
  }
  async function loadModel(cacheOnly = false) {
    if (modelLoading.current || aiState === "loading") return false;
    modelLoading.current = true;
    if (!cacheOnly) cacheProbe.current?.abort();
    setLoadOrigin(cacheOnly ? "cache" : "manual");
    setCacheState(cacheOnly ? "loading" : "manual");
    setAiError("");
    setAiState("loading");
    setAiPercent(null);
    setAiProgress(cacheOnly ? "Запускаем выбранную модель из кэша без скачивания ресурсов…" : "Проверяем возможность обработки на устройстве…");
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const { createLocalClient } = await import("./ai-client");
      if (!alive.current) return false;
      ai.current?.dispose();
      const client = createLocalClient(selectedModel, cacheOnly);
      ai.current = client;
      const loading = client.load((report) => {
        if (alive.current) {
          setAiProgress(cacheOnly ? `Кэш: ${report.text}` : report.text);
          if (typeof report.progress === "number" && Number.isFinite(report.progress))
            setAiPercent(Math.round(Math.min(1, Math.max(0, report.progress)) * 100));
        }
      });
      if (cacheOnly) await Promise.race([
        loading,
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => {
            client.dispose();
            reject(new LocalModelError("Не удалось запустить модель из кэша за 45 секунд. Продолжайте вручную или нажмите загрузку модели."));
          }, 45_000);
        }),
      ]);
      else await loading;
      if (!alive.current) return false;
      setAiState("ready");
      if (cacheOnly) setCacheState("ready");
      return true;
    } catch (error) {
      if (alive.current) {
        ai.current?.dispose();
        ai.current = null;
        setAiState("error");
        if (cacheOnly) setCacheState("failed");
        setAiError(cacheOnly
          ? "Автозапуск из кэша не выполнен. Ресурс мог исчезнуть, повредиться или не хватило GPU. Ничего не скачивалось; продолжайте заполнять поля или загрузите модель кнопкой."
          : (error instanceof Error ? error.message : typeof error === "string" ? error : "") ||
            "Не удалось загрузить модель. Контролы остаются доступны.");
      }
      return false;
    } finally {
      clearTimeout(timeout);
      modelLoading.current = false;
    }
  }
  useEffect(() => {
    if (!autoLoad) { if (aiState === "off") setCacheState("paused"); return; }
    if (aiState !== "off" || busy || modelLoading.current || autoAttempted.current.has(selectedModel)) return;
    let cancelled = false;
    const controller = new AbortController();
    cacheProbe.current = controller;
    setCacheState("checking");
    void import("./model-cache").then(({ inspectModelCache }) => inspectModelCache(selectedModel, controller.signal))
      .then(async (status) => {
        if (cancelled || !alive.current || modelLoading.current) return;
        autoAttempted.current.add(selectedModel);
        if (status !== "complete") { setCacheState(status); return; }
        const ready = await loadModel(true);
        if (!ready || !alive.current) return;
        const task = pendingTaskRef.current;
        if (task && task.epoch === ocrEpoch.current && flowRef.current.step === 2) {
          pendingTaskRef.current=null; setPendingOcr(null);
          await suggest(task.text, { source: "OCR", base: task.base, forceModel: true, epoch:task.epoch });
        }
      }).catch(() => { if (!cancelled && alive.current) setCacheState("unavailable"); });
    return () => { cancelled = true; controller.abort(); if (cacheProbe.current === controller) cacheProbe.current = null; };
  }, [autoLoad, selectedModel, aiState, busy]);
  async function suggest(
    text: string,
    {
      source = "chat",
      base = flowRef.current.draft,
      forceModel = false,
      epoch = ocrEpoch.current,
    }: { source?: AssistantSource; base?: Draft; forceModel?: boolean; epoch?:number } = {},
  ) {
    const state = flowRef.current;
    const parsed =
      source === "chat"
        ? guidedInput(text, state)
        : { proposals: [], timing: null, goal: null };
    const usingModel = Boolean((aiReady || forceModel) && ai.current);
    let hint: AssistantInput["hint"] =
      source === "OCR" ? "fill" : usingModel ? "unclear" : detectIntent(text);
    if (!usingModel && hint === "unclear" && parsed.proposals.length)
      hint = "fill";
    const rules = usingModel || hint === "question" ? [] : parsed.proposals;
    const request: AssistantInput = {
      text,
      source,
      hint,
      context: buildContext(state, source, parsed.proposals),
      rules,
      hasMetaChange: Boolean(parsed.goal || parsed.timing),
      history: source === "chat" ? messages.slice(-4) : [],
    };
    setMessageBusy(true);
    setAiError("");
    try {
      const client = ai.current;
      const output =
        (aiReady || forceModel) && client
          ? await client.analyze(request)
          : analyzeWithoutModel(request);
      if (!alive.current || (source === "OCR" && (epoch !== ocrEpoch.current || flowRef.current.step !== 2))) return;
      if (output.intent === "question" || output.intent === "unclear") {
        dispatch({ type: "REPORT", report: output.report });
        append(
          output.intent === "question"
            ? answerQuestion(text, flowRef.current, output.questionField, requirementPackRef.current)
            : output.questionField === "surname" ||
                output.questionField === "givenNames"
              ? "Данные об имени получил, но порядок неясен. Уточните, какая часть — фамилия, какая — имя. Написание менять не буду."
              : "Не смог однозначно понять сообщение. Уточните, что хотите сообщить или узнать; поля не менял.",
        );
      } else {
        if(source === "OCR")setRevealPassport(n=>n+1);
        dispatch({
          type: "PROCESS",
          proposals: output.proposals,
          base,
          baseRevision: state.revision,
          parsed,
          report: output.report,
        });
        if (output.intent === "mixed") append(answerQuestion(text, flowRef.current, output.questionField, requirementPackRef.current));
        else if (!output.proposals.length && !parsed.goal && !parsed.timing)
          append("Не удалось прочитать значение. Уточните его или заполните поле вручную.", "assistant", "status");
      }
    } catch (error) {
      if (alive.current && (source !== "OCR" || (epoch === ocrEpoch.current && flowRef.current.step === 2))) {
        if (error instanceof LocalModelError && error.fatal) {
          ai.current?.dispose();
          ai.current = null;
          setAiState("error");
        }
        const message =
          error instanceof LocalModelError
            ? error.message
            : "Не удалось разобрать JSON/структуру ответа локального pipeline. Значения не внесены.";
        setAiError(message);
        const report = emptyReport(
          hint,
          source,
          usingModel
            ? "Локальный LangChain pipeline"
            : "Правила без модели",
          state.step,
        );
        report.status = "error";
        report.method = usingModel ? "llm" : "rules";
        report.issues.push({ message, severity: "error" });
        dispatch({ type: "REPORT", report });
        append(
          "Заполнение не выполнено. Причина показана в отчёте; принятые поля не перезаписаны.",
        );
        if (source === "OCR") setPendingOcr({ text, base, epoch });
      }
    } finally {
      if (alive.current) setMessageBusy(false);
    }
  }
  function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!input.trim() || busy) return;
    const text = input.trim(),
      state = flowRef.current;
    setInput("");
    append(text, "user");
    if (/^(?:не знаю|позже|пропустить|пока не знаю)[.!]?$/i.test(text)) {
      const key = activeField(state);
      if (key === "country") {
        append(
          "Для выбора маршрута нужна страна. Остальное можно уточнить позже.",
        );
        return;
      }
      const report = emptyReport(
        "fill",
        "chat",
        "Команда интерфейса",
        state.step,
      );
      if (key) {
        dispatch({ type: "SKIP_FIELD", key });
        report.metaChanges.push(
          `${fieldMap[key].label}: оставлено для уточнения`,
        );
      }
      dispatch({ type: "REPORT", report });
      append("Оставим это для уточнения, без выдуманных значений.");
      return;
    }
    void suggest(text);
  }
  function ocrRecognized(text: string) {
    if(flowRef.current.step !== 2)return;
    setLastOcrText(text);setRevealPassport(n=>n+1);
    const base = ocrBase.current || flowRef.current.draft;
    const epoch=ocrEpoch.current;
    if (aiReady) {
      setPendingOcr(null);
      void suggest(text, { source: "OCR", base, epoch });
    } else {
      setPendingOcr({ text, base, epoch });
      const report = emptyReport(
        "fill",
        "OCR",
        "Tesseract · модель не загружена",
        flowRef.current.step,
      );
      report.status = "waiting-model";
      report.issues.push({
        message:
          "Страница прочитана, но извлечение полей ещё не выполнено. Загрузите модель либо заполните поля вручную.",
        severity: "warning",
      });
      dispatch({ type: "REPORT", report });
    }
  }
  function cancelOcr() {
    ocrEpoch.current++; pendingTaskRef.current=null;
    setPendingOcr(null);setRevealPassport(n=>n+1);
    const report = emptyReport(
      "fill",
      "OCR",
      "Tesseract без LLM",
      flowRef.current.step,
    );
    report.status = "cancelled";
    report.issues.push({
      message:
        "Автоматическое заполнение из OCR отменено. Заполните поля вручную.",
      severity: "warning",
    });
    dispatch({ type: "REPORT", report });
  }
  function ocrError(message: string) {
    const report = emptyReport(
      "fill",
      "OCR",
      "Tesseract",
      flowRef.current.step,
    );
    report.status = "error";
    report.issues.push({ message, severity: "error" });
    dispatch({ type: "REPORT", report });
  }
  async function startModel() {
    if (pendingTaskRef.current) await continueOcr();
    else await loadModel();
  }
  async function continueOcr() {
    const task = pendingOcr;
    if (!task || busy || task.epoch !== ocrEpoch.current || flowRef.current.step !== 2) return;
    const ready = aiReady || (await loadModel());
    if (ready && alive.current && pendingTaskRef.current === task && task.epoch === ocrEpoch.current && flowRef.current.step === 2) {
      pendingTaskRef.current=null; setPendingOcr(null);
      await suggest(task.text, {
        source: "OCR",
        base: task.base,
        forceModel: true,
        epoch:task.epoch,
      });
    }
  }
  function saveAppointment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAppointmentNotice("");
    if (
      (appointment && !validDate(appointment)) ||
      event.currentTarget.querySelector("input")?.validity.badInput
    ) {
      setAppointmentError(appointment ? `Дата «${appointment.slice(0,40)}» некорректна. Укажите календарную дату.` : "Укажите корректную календарную дату.");
      return;
    }
    if (!trip || trip.country !== country) {
      setAppointmentError("Сначала подтвердите шаг поездки.");
      return;
    }
    persist({ ...trip, appointmentDate: appointment || null });
    setAppointmentError("");
    setAppointmentNotice(
      appointment ? "Дата сохранена. Это не бронирование." : "Дата очищена.",
    );
  }
  const appointmentUnsaved =
    appointment !==
    (trip?.country === country ? trip.appointmentDate || "" : "");
  function renderField(key: FieldId) {
    const field = fieldMap[key];
    return (
      <Field
        key={key}
        field={field}
        state={flow.draft[key]}
        error={flow.errors[key]}
        issues={fieldIssues(flow.report, key)}
        onFormatError={(message) => dispatch({ type: "INPUT_ERROR", key, message })}
        onDirty={() => dispatch({ type: "EDIT", key, value: flowRef.current.draft[key].value, touch: true })}
        onFocus={() => dispatch({ type: "FOCUS", key })}
        onEdit={(value) => edit(key, value)}
      />
    );
  }
  const passportContent = visitedData ? <PassportImport flow={flow} dispatch={dispatch} busy={busy}
    onManual={cancelOcr} reviewRef={passportReviewBlock}
    onRetry={lastOcrText.trim() ? ()=>{ocrBase.current=flowRef.current.draft;ocrRecognized(lastOcrText);} : undefined}
    model={{state:aiState,label:selectedModelInfo.label,download:selectedModelInfo.download,percent:aiPercent,pending:!!pendingOcr,error:aiError,origin:loadOrigin,onContinue:continueOcr}}
    reader={{active:flow.step===2,aiBusy:messageBusy||aiState==="loading",extracting:messageBusy&&flow.report?.source==="OCR",
      onStart:()=>{setRevealPassport(n=>n+1);ocrEpoch.current++;ocrBase.current=flowRef.current.draft;const report=emptyReport("fill","OCR","Tesseract",flowRef.current.step);report.status="processing";dispatch({type:"REPORT",report});},
      onError:ocrError,onBusy:value=>{if(alive.current)setOcrBusy(value);},
      onText:value=>{if(!alive.current)return;ocrEpoch.current++;pendingTaskRef.current=null;setPendingOcr(null);setLastOcrText(value);if(flowRef.current.step===2)dispatch({type:"CLEAR_OCR"});},
      onRecognized:ocrRecognized}} /> : null;
  function renderChecklist(stage: "documents" | "review") {
    if (!countryConfirmed || !requirementPack) return null;
    return <>
      <RequirementsContext pack={requirementPack} city={flow.draft.submissionCity.value} onEditCity={()=>dispatch({type:"GO",step:0})} />
      <RequirementsChecklist items={stage === "documents" ? items.filter(item=>item.key !== "application") : items}
        prefix={stage} checked={trip?.country === country ? trip.checked : []}
        disabled={busy || legacyBlocked || requirementPack.stale || !flow.draft.submissionCity.confirmed}
        onUpdate={(id, checked) => {
          if (trip?.country === country) persist({ ...trip, checked: checked
            ? [...new Set([...trip.checked, id])] : trip.checked.filter(value => value !== id) });
        }} />
    </>;
  }
  return (
    <>
      <div className="workspace-heading">
        <div>
          <div className="heading-with-help"><h1>Визовая анкета в Японию</h1>
            <InfoHelp label="Подготовка анкеты" qa="help-app"><p>Туристическая поездка, гражданство РФ, 18+. Один заявитель, однократный въезд. Заполняйте поля или отвечайте помощнику. Доступны все этапы; переход не подтверждает сведения. Подпись, фото и подача — самостоятельно.</p></InfoHelp>
          </div>
        </div>
        <Button
          className="mobile-helper-trigger"
          view="outlined"
          ref={helperTrigger}
          aria-expanded={helperOpen}
          aria-controls="helper-panel"
          onClick={() => setHelperOpen(true)}
        >
          <Comment width={18} height={18} />
          Помощник ·{" "}
          {aiReady
            ? "модель готова"
            : aiState === "loading"
              ? "загрузка"
              : "модель не загружена"}
        </Button>
      </div>
      <div className="privacy-note label-with-help"><span>Документ обрабатывается в браузере</span>
        <InfoHelp label="Хранение и безопасность" qa="help-privacy"><p>OCR и извлечение сведений выполняются на устройстве, без отправки документа в облачную модель. Ресурсы распознавания и модели могут загружаться из сети. Полный аудит безопасности ещё не выполнен. Результат — бланк PDF для сверки, не поданное заявление.</p><p>Поездка и отметки сохраняются в браузере. Анкета сохраняется только по отдельному согласию ниже: без шифрования, в одном demo-профиле этого браузера. Учебный вход не защищает данные. Файл, OCR-текст, чат и PDF не сохраняются; скачанный PDF остаётся на устройстве.</p></InfoHelp>
      </div>
      <section className="application-saving" aria-label="Сохранение анкеты">
        <Checkbox qa="remember-application" checked={rememberApplication} disabled={["corrupt","future"].includes(applicationStore.kind)} onUpdate={checked=>{
          if(!checked){removeSavedApplication();return;}
          if(cleared&&applicationStore.data&&!window.confirm("Заменить сохранённую анкету полями текущего сеанса?"))return;
          setSaveNotice("");setRememberApplication(true);
        }}>Сохранять анкету на этом устройстве</Checkbox>
        <p className="caption">{rememberApplication?"Введённые поля сохраняются автоматически. ":"Без согласия поля анкеты исчезнут после перезагрузки. "}Без шифрования. Доступно любому, кто использует этот браузер; учебный вход не защищает данные. Файл паспорта, OCR, чат и PDF не сохраняются.</p>
        {applicationStore.data&&!cleared&&<p className="caption">Сохранённые поля восстановлены. PDF подготовьте заново; неподтверждённые сведения по-прежнему требуют сверки.</p>}
        {applicationStore.kind!=="ready"&&<p role="alert" className="field-error">{applicationStore.kind==="future"?"Сохранённая анкета более новой версии: она не открывается и не перезаписывается.":applicationStore.kind==="corrupt"?"Сохранённая анкета повреждена: она не открывается и не перезаписывается.":"Хранилище анкеты недоступно: изменения могут остаться только в этой вкладке."}</p>}
        {(rememberApplication||applicationStore.data||["corrupt","future"].includes(applicationStore.kind))&&<Button view="flat" qa="delete-saved-application" onClick={removeSavedApplication}>Удалить сохранённую анкету</Button>}
        {saveNotice&&<p role="status">{saveNotice}</p>}
      </section>
      <p className="sr-only" role="status">{clearNotice}</p>
      {legacyBlocked && <div className="storage-notice" role="status">
        <p>В браузере сохранена поездка в другую страну. Она не перенесена в Японию. Новая поездка заменит её сохранение; пока замена не разрешена, сохранение и переход дальше заблокированы.</p>
        <Button view="outlined" onClick={() => { if (window.confirm("Начать поездку в Японию и заменить старое сохранение? Прежние отметки не перенесутся.")) { setReplaceLegacy(true); setTrip(null); setAppointment(""); } }}>Начать поездку в Японию</Button>
      </div>}
      {stored.kind !== "ready" && (
        <div className="storage-notice" role="status">
          <p>
            {stored.kind === "future"
              ? "Сохранение поездки более новой версии: оно не перезаписывается."
              : stored.kind === "corrupt"
                ? "Повреждённое сохранение не изменяется."
                : "Хранилище недоступно: поездка может не сохраниться."}
          </p>
          {stored.kind === "corrupt" && (
            <Button
              view="flat"
              onClick={() => {
                if (
                  window.confirm(
                    "Удалить повреждённое сохранение и начать личный сеанс заново?",
                  ) &&
                  clear(TRIP_KEY)
                )
                  onClear();
              }}
            >
              Сбросить повреждённую поездку
            </Button>
          )}
        </div>
      )}
      <TabProvider value={String(flow.step)}>
      <nav
        ref={navigation}
        className="flow-navigation"
        aria-label="Шаги подготовки"
      >
        <TabList size="l" contentOverflow="scroll" activateOnFocus={false} aria-label="Разделы подготовки">
          {visibleStages.map(index => (
            <Tab key={index} value={String(index)} href={stagePaths[index]}
              aria-current={flow.step === index ? "page" : undefined}
              onClick={(event: React.MouseEvent<HTMLAnchorElement>) => {
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                dispatch({type:"GO",step:index as StepIndex});
              }}
              onKeyDown={(event: React.KeyboardEvent<HTMLAnchorElement>) => {
                if (event.key === " " && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
                  event.preventDefault();
                  dispatch({type:"GO",step:index as StepIndex});
                }
              }}>
              {steps[index].title}
            </Tab>
          ))}
        </TabList>
      </nav>
      <div className="surface workbench guided-workbench">
        <section className="primary-panel" aria-label="Текущий шаг">
          <div className="step-heading">
            <div className="heading-with-help"><h2 ref={stepTitle} tabIndex={-1}>{steps[flow.step].title}</h2>
              <InfoHelp label={steps[flow.step].title} qa={`help-stage-${flow.step}`}><p>{steps[flow.step].description}</p><p>Этап {visibleStages.findIndex(index=>index===flow.step) + 1} из {visibleStages.length}. Любой этап можно открыть сразу; «Далее» отдельно подтверждает текущий блок.</p></InfoHelp>
            </div>
          </div>
          {ocrBusy && flow.step!==2 && <p role="status">Паспорт распознаётся на устройстве…</p>}
          {flow.notice && (!flow.report || !Object.values(processingNotices).includes(flow.notice)) && (
            <p className="flow-notice" role="status">
              {flow.notice}
            </p>
          )}
          {!(flow.step === 2 && visitedData && flow.report?.source === "OCR") && (
            <ProcessingDetails report={flow.report} busy={messageBusy} validation={flow.errors} />
          )}
          <ProposalReview flow={flow} dispatch={dispatch} busy={busy} targetRef={reviewBlock}
            fields={flow.step===2 ? flow.pending.filter(p=>!passportKeys.includes(p.field)).map(p=>p.field) : undefined} />
          <TabPanel value="0" hidden={flow.step !== 0}>
            <div className="draft-fields">
              <div className="application-context" aria-label="Контекст подачи">{renderField("submissionCity")}</div>
              <div className="date-pair">
                {renderField("startDate")}
                {renderField("endDate")}
              </div>


            </div>
          </TabPanel>
          <TabPanel value="2" hidden={flow.step !== 2}>
            {flow.goal === "prepare" && (
              <>
                <div className="draft-fields">
                  {renderField("occupation")}
                </div>
                {flow.draft.occupation.value === "STUDENT" && <div className="student-eligibility">
                  <div className="label-with-help"><span>Специальный перечень для студентов</span><InfoHelp label="Условия для студентов" qa="help-student"><p>Без подтверждения доходов: только граждане РФ, однократный въезд и подходящие вузы. Для Петербурга категорию вуза нужно уточнить в визовом отделе; выбор занятости сам по себе не подтверждает соответствие.</p><a href="https://www.ru.emb-japan.go.jp/itpr_ja/ryoji201908302.html" target="_blank" rel="noopener noreferrer">Официальные условия для студентов</a></InfoHelp></div>
                  <Checkbox checked={studentEligible} onUpdate={setStudentEligible}>Подтверждаю соответствие моего вуза и статуса условиям специального перечня (для Петербурга уточнил(а) категорию вуза)</Checkbox>

                </div>}
                {passportContent}
                <ApplicationFields values={application} errors={extraErrors} coreErrors={flow.errors} revealPassport={revealPassport}
                  renderCore={renderField}
                  onFormatError={(key,message)=>setExtraErrors(prev=>({...prev,[key]:message}))}
                  onChange={(key,value)=>{setApplication(prev=>({...prev,[key]:value}));setApplicationConfirmed(false);setExtraErrors(prev=>({...prev,[key]:""}));}} />
                <div className="heading-with-help section-title"><h3>Соберите остальные документы</h3><InfoHelp label="Документы на этом этапе"><p>{disclaimer}</p><p>Для просмотра достаточно выбрать город. Даты и паспорт не нужны; выбор города не подтверждает остальные сведения.</p></InfoHelp></div>
              </>
            )}
            <p>Отмечайте уже собранные документы. Анкету проверите и скачаете на следующем этапе — там же будет полный чек-лист с печатью и подписью.</p>
            {renderChecklist("documents")}
          </TabPanel>
          <TabPanel value="3" hidden={flow.step !== 3} className="summary-panel">
            {flow.step === 3 && <ApplicationResult flow={flow} values={application} confirmed={applicationConfirmed}
              signature={signature + JSON.stringify(application) + applicationConfirmed}
              disabled={busy || Boolean(flow.pending.length) || Boolean(pendingOcr) || appointmentUnsaved || legacyBlocked}
              onEdit={openApplicationEditor} />}
            <div className="heading-with-help"><h3>Полный чек-лист подготовки</h3><InfoHelp label="Остаток подготовки"><p>Отметки означают вашу проверку, не проверку консульством. Условные пункты нужны только в указанной ситуации. Подпись, фото, запись, оплата и подача приложением не выполнены. Все отметки не означают готовность полного пакета.</p></InfoHelp></div>
            <p>Сверьте обе страницы анкеты, скачайте PDF, затем распечатайте и подпишите. Отмечайте выполненное здесь — отметки собранных документов общие с предыдущим этапом.</p>
            {renderChecklist("review")}
            {countryConfirmed && (
              <section className="appointment">
                <div className="heading-with-help"><h3>Подача документов</h3><InfoHelp label="Приём и подача"><p>Откройте официальный порядок выбранного маршрута. Если уже записались, дату можно сохранить для себя. Это не бронирование и не запись через приложение.</p></InfoHelp></div>
                <a
                  className="external-link"
                  href={submissionSource?.url || countryData?.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Порядок подачи для выбранного маршрута
                  <ArrowUpRight width={16} height={16} />
                  <span className="sr-only"> — новая вкладка</span>
                </a>
                <form onSubmit={saveAppointment} noValidate>
                  <div className="label-with-help"><label htmlFor="appointment">Дата приёма</label><InfoHelp label="Дата назначенного приёма"><p>Необязательно. Укажите только уже назначенный приём. Сохраняется в браузере, прошлые даты допустимы. Это не бронирование.</p></InfoHelp></div>
                  <DateInput id="appointment" label="Дата назначенного приёма" value={appointment}
                    hasClear={false} invalid={Boolean(appointmentError)}
                    describedBy={appointmentError ? "appointment-error" : undefined}
                    onUpdate={(value) => { setAppointment(value); setAppointmentError(""); setAppointmentNotice(""); }}
                    onFormatError={setAppointmentError} />
                  {appointmentError && (
                    <p role="alert" className="field-error" id="appointment-error">
                      {appointmentError}
                    </p>
                  )}
                  {appointmentUnsaved && (
                    <p className="caption">
                      Дата ещё не сохранена. Сохраните или очистите её перед
                      подготовкой PDF.
                    </p>
                  )}
                  <div className="button-row">
                    <Button view="outlined" type="submit">
                      Сохранить дату
                    </Button>
                    <Button
                      view="flat"
                      onClick={() => {
                        setAppointment("");
                        setAppointmentError("");
                        if (trip?.country === country)
                          persist({ ...trip, appointmentDate: null });
                        setAppointmentNotice("Дата очищена.");
                      }}
                    >
                      Очистить дату
                    </Button>
                  </div>
                  <p className="caption" role="status">
                    {appointmentNotice}
                  </p>
                </form>
              </section>
            )}
          </TabPanel>
          {flow.step < 3 && (
            <div className="step-actions">
              {flow.step > 0 && (
                <Button
                  view="flat"
                  disabled={busy}
                  onClick={() =>
                    dispatch({
                      type: "GO",
                      step: flow.step === 2 ? 0 : 2,
                    })
                  }
                >
                  Назад
                </Button>
              )}
              <Button
                view="action"
                onClick={next}
                disabled={busy || Boolean(pendingOcr) || legacyBlocked}
              >
                Далее
              </Button>
            </div>
          )}
        </section>
        <HelperContainer mobile={mobile} open={helperOpen} keepMounted disableTransition disableVisuallyHiddenDismiss
          className="mobile-helper-modal" aria-labelledby="helper-title"
          initialFocus={composer} returnFocus={reviewRequested.current ? false : helperTrigger}
          onOpenChange={setHelperOpen}
          onTransitionOutComplete={() => {
            if (!reviewRequested.current) return;
            reviewRequested.current = false;
            const target=flowRef.current.step===2 && flowRef.current.pending.some(p=>passportKeys.includes(p.field)) ? passportReviewBlock.current : reviewBlock.current;
            target?.focus({ preventScroll: true });
            target?.scrollIntoView({ block: "start", behavior: "instant" });
          }}>
        <aside
          id="helper-panel"
          className={`conversation helper-panel ${helperOpen ? "helper-open" : ""}`}
          aria-labelledby="helper-title"
        >
          <div className="conversation-heading">
            <div className="heading-with-help"><h2 id="helper-title">Помощник</h2><InfoHelp label="Помощник" qa="help-assistant"><p>Можно отвечать сообщениями или использовать контролы. Сейчас: {steps[flow.step].title}{flow.focused && flow.focused !== "period" ? ` · ${fieldMap[flow.focused].label}` : ""}.</p><p>Без LLM простой разбор понимает не все фразы. Для исправления назовите поле и значение, например «фамилия BROWN».</p><p>Ответы ограничены описаниями полей и официальными ссылками, это не свободная визовая консультация. Результат и ошибки показаны у полей и в отчёте.</p></InfoHelp></div>
            <Button
              view="flat"
              className="mobile-helper-close"
              aria-label="Закрыть помощника"
              onClick={() => setHelperOpen(false)}
            >
              <Xmark width={20} height={20} />
            </Button>
          </div>
          <ModelPanel status={aiState} selected={selectedModel} origin={loadOrigin} cacheState={cacheState}
            percent={aiPercent} progress={aiProgress} error={aiState === "error" ? aiError : ""} busy={busy}
            onStart={startModel} onSelect={(id) => {
              cacheProbe.current?.abort();
              ai.current?.dispose(); ai.current = null;
              setAiState("off"); setAiError(""); setLoadOrigin(null);
              autoAttempted.current.delete(id);
              setCacheState(autoLoad ? "checking" : "paused"); setSelectedModel(id);
            }} />
          <p className="helper-question" aria-live="polite">
            {question(flow)}
          </p>
          <div
            className="messages"
            ref={messagesBox}
            aria-live="polite"
            aria-relevant="additions"
          >
            {messages.map((message, i) => (
              <div key={i} className={`message message-${message.role}`}>
                <span className="message-author">
                  {message.role === "user" ? "Вы" : "Помощник"}
                </span>
                <p>{message.text}</p>
              </div>
            ))}
          </div>
          {mobile && helperOpen && flow.report && !messageBusy && (
            <p className="caption helper-result" role="status">
              {processingSummary(flow.report, flow.errors)}{flow.report.method === "rules" ? " · без LLM" : ""}.
            </p>
          )}
          {mobile && helperOpen && flow.pending.length > 0 && (
            <div>
              <Button view="outlined" onClick={() => {
                reviewRequested.current = true;
                setHelperOpen(false);
              }}>Перейти к сверке изменений</Button>
            </div>
          )}
          {messageBusy && (
            <p role="status" className="caption">
              Разбираем сведения на устройстве…
            </p>
          )}
          <form className="composer" onSubmit={send}>
            <div className="composer-field" data-disabled={busy}>
            <label htmlFor="chat-message" className="sr-only">
              Сообщение помощнику
            </label>
            <TextArea
              className="chat-textarea"
              view="clear"
              id="chat-message"
              controlRef={composer}
              rows={3}
              controlProps={{ maxLength: 6000, style: { resize: "vertical", minHeight: 100 } }}
              value={input}
              placeholder={
                flow.step === 0
                  ? "Например, начало поездки: 2027-06-10"
                  : "Ответьте на уточнение или сообщите исправление…"
              }
              onUpdate={setInput}
              disabled={busy}
            />
            <Button
              className="composer-send"
              view="normal"
              type="submit"
              title="Отправить сообщение"
              aria-label="Отправить сообщение"
              disabled={busy || !input.trim()}
            >
              <ArrowUp width={20} height={20} />
            </Button>
            </div>
          </form>

        </aside>
        </HelperContainer>
      </div>
      </TabProvider>
      <div className="session-footer">
        <div className="label-with-help"><span>Личный сеанс</span><InfoHelp label="Личный сеанс"><p>Очистка удаляет текущие поля, файл, PDF и диалог из памяти. Сохранённая анкета, поездка, отметки и приём остаются. Чтобы удалить анкету из браузера, используйте «Удалить сохранённую анкету». Текущий маршрут не сбрасывается.</p></InfoHelp></div>
        <Button
          view="flat"
          onClick={() => {
            if (
              window.confirm(
                "Очистить временный сеанс: поля, файлы, PDF и чат? Сохранённая анкета, поездка, отметки и приём останутся. После перезагрузки сохранённая анкета может восстановиться.",
              )
            )
              onClear();
          }}
        >
          Очистить личный сеанс
        </Button>
      </div>
    </>
  );
}
export default function App({ dateLocale = "ru" }: { dateLocale?: "ru" | "en" } = {}) {
  const [settings, setSettings] = useState(() => load(THEME_KEY)),
    [theme, setTheme] = useState(settings.data?.theme || "system"),
    [systemDark, setSystemDark] = useState(
      () => matchMedia("(prefers-color-scheme: dark)").matches,
    ),
    [session, setSession] = useState(0);
  const [auth,setAuth]=useState(readDemoSession);
  const [authNotice,setAuthNotice]=useState("");
  function login() {
    const durable=startDemoSession();
    setAuth({signedIn:true,unavailable:!durable});
    setAuthNotice(durable?"":"Отметка входа не сохранилась: после перезагрузки потребуется войти снова.");
  }
  function logout() {
    const removed=endDemoSession();
    setAuth({signedIn:false,unavailable:!removed});setSession(0);
    setAuthNotice(removed?"Вы вышли. Сохранённая анкета не удалена.":"Сеанс закрыт в этой вкладке. Браузер не подтвердил удаление отметки входа; после reload она может восстановиться.");
  }
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)"),
      handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }, []);
  const resolved = theme === "system" ? (systemDark ? "dark" : "light") : theme;
  useEffect(() => {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
  }, [resolved]);
  function toggle() {
    const next = resolved === "dark" ? "light" : "dark";
    setTheme(next);
    if (["future", "corrupt"].includes(settings.kind)) return;
    const ok = save(THEME_KEY, { schemaVersion: 1, theme: next });
    setSettings({
      kind: ok ? "ready" : "unavailable",
      data: { schemaVersion: 1, theme: next },
    });
  }
  return (
    <Provider theme={resolved} lang={dateLocale}>
      <div className="app">
        <header className="header">
          <div className="brand">
            <Passport width={22} height={22} />
            <span>Визовый помощник</span>
          </div>
          <div className="header-actions">
          {auth.signedIn&&<><span className="caption">admin</span><Button view="flat" qa="demo-logout" onClick={logout}>Выйти</Button></>}
          <Button
            view="flat"
            aria-label={
              resolved === "dark"
                ? "Включить светлую тему"
                : "Включить тёмную тему"
            }
            title={
              resolved === "dark"
                ? "Включить светлую тему"
                : "Включить тёмную тему"
            }
            onClick={toggle}
          >
            {resolved === "dark" ? (
              <Sun width={20} height={20} />
            ) : (
              <Moon width={20} height={20} />
            )}
          </Button>
          </div>
        </header>
        <main>
          {dateLocale === "en" && <p className="caption" role="status">Русская локаль календаря не загрузилась. Используется английская; формат даты — ДД.ММ.ГГГГ. Можно продолжить или перезагрузить страницу.</p>}
          {settings.kind !== "ready" && (
            <p className="caption" role="status">
              {settings.kind === "unavailable"
                ? "Тема работает только в этой вкладке: хранилище недоступно."
                : "Настройки темы повреждены или имеют более новую версию и не перезаписываются."}
            </p>
          )}
          {authNotice&&<p className="auth-notice" role="status">{authNotice}</p>}
          {auth.unavailable&&!authNotice&&<p role="status">Хранилище сеанса недоступно. Учебный вход будет работать только в памяти.</p>}
          {auth.signedIn?<Workspace key={session} autoLoad={session === 0} cleared={session > 0} onClear={() => setSession((v) => v + 1)} />:<DemoLogin onLogin={login}/>}
        </main>
      </div>
    </Provider>
  );
}
