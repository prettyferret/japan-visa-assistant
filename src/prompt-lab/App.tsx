import React, { useEffect, useRef, useState } from "react";
import { Moon, Sun } from "@gravity-ui/icons";
import { Button, Loader, Provider, Select, TextArea, Disclosure } from "../ui";
import { DEFAULT_MODEL, isModelId, modelInfo, modelOptions } from "../models";
import type { ModelId } from "../models";
import { fieldMap } from "../draft";
import { applicationNamePrompt, FULL_NAME_OCR, LAB_PARAMETERS, requestProblem, SAMPLE_OCR } from "./logic";
import { initialLabState, LabSession } from "./session";
import { createLabTransport } from "./transport";
import type { TransportFactory } from "./transport";
const baseline = applicationNamePrompt();

export default function PromptLab({ transportFactory = createLabTransport }: { transportFactory?: TransportFactory } = {}) {
  const [system, setSystem] = useState(baseline), [text, setText] = useState(SAMPLE_OCR);
  const [model, setModel] = useState<ModelId>(DEFAULT_MODEL), [state, setState] = useState(initialLabState);
  const [inputError, setInputError] = useState("");
  const [systemDark, setSystemDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  const [manualTheme, setManualTheme] = useState<"light" | "dark" | null>(null);
  const session = useRef<LabSession | null>(null), ocrControl = useRef<HTMLTextAreaElement | null>(null),
    systemControl = useRef<HTMLTextAreaElement | null>(null), loadControl = useRef<HTMLButtonElement | null>(null),
    resultHeading = useRef<HTMLHeadingElement | null>(null);
  const theme = manualTheme || (systemDark ? "dark" : "light");
  useEffect(() => {
    let alive = true;
    const current = new LabSession(transportFactory, (next) => { if (alive) setState(next); });
    session.current = current;
    return () => { alive = false; current.close(); session.current = null; };
  }, [transportFactory]);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  const busy = state.phase === "loading" || state.phase === "running";
  const running = state.phase === "running";
  const modelLocked = busy || state.phase === "ready";
  const info = modelInfo(model), result = state.result;
  const changedSinceRun = Boolean(result && (result.request.systemPrompt !== system || result.request.ocrText !== text || result.request.modelId !== model));
  useEffect(() => {
    if (state.result) {
      resultHeading.current?.focus({ preventScroll: true });
      resultHeading.current?.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }, [state.result]);
  function stopModel() {
    session.current?.close();
    requestAnimationFrame(() => loadControl.current?.focus());
  }
  function sample(value: string) {
    if (text && text !== SAMPLE_OCR && text !== FULL_NAME_OCR && !window.confirm("Заменить текущий OCR-текст синтетическим примером?")) return;
    setText(value); setInputError("");
  }
  function run(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const request = { modelId: model, systemPrompt: system, ocrText: text };
    const problem = requestProblem(request); setInputError(problem);
    if (!problem) void session.current?.run(request);
    else requestAnimationFrame(() => (!system.trim() ? systemControl : ocrControl).current?.focus());
  }
  return <Provider theme={theme} lang="ru">
    <div className="app prompt-lab">
      <header className="header">
        <a href="/">Визовый помощник</a>
        <Button view="flat" aria-label={theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему"}
          onClick={() => setManualTheme(theme === "dark" ? "light" : "dark")}>
          {theme === "dark" ? <Sun width={20} height={20} /> : <Moon width={20} height={20} />}
        </Button>
      </header>
      <main>
        <h1>Лаборатория промпта имени</h1>
        <p>Меняйте системный промпт и проверяйте, что вернула модель, а что пропустил код приложения.</p>
        <p className="privacy-note">Только синтетический или обезличенный OCR-текст. Это локальный dev-стенд: ввод и ответы не сохраняются после перезагрузки, рабочий промпт и анкета приложения не изменяются. Проверка безопасности реальных документов не завершена.</p>
        <div className="surface lab-surface">
          <section aria-labelledby="lab-model-title">
            <h2 id="lab-model-title">Модель</h2>
            <label id="lab-model-label">Версия WebLLM</label>
            <Select id="lab-model" aria-labelledby="lab-model-label" value={[model]} disabled={modelLocked}
              options={modelOptions.map((entry) => ({ value: entry.id, content: `${entry.label} · ${entry.download}` }))}
              onUpdate={(values) => { if (isModelId(values[0])) setModel(values[0]); }} />
            <p className="caption"><code>{model}</code></p>
            <p className="caption">{info.note} Запуск по кнопке может скачать {info.download} с Hugging Face/GitHub; доступный кэш этого origin WebLLM может переиспользовать. OCR-текст в запросы за весами не добавляется; обработка на WebGPU, облачного inference нет.</p>
            <p className="caption">Перед запуском закройте другую вкладку с загруженной моделью: две копии могут не поместиться в GPU. Остановка worker не удаляет скачанные веса из кэша.</p>
            <div className="button-row">
              <Button id="lab-load" ref={loadControl} view="outlined" disabled={modelLocked} onClick={() => void session.current?.load(model)}>
                Запустить ({info.download.replace("около ", "~")})
              </Button>
              <Button view="flat" disabled={state.phase === "off" || state.phase === "error"} onClick={stopModel}>
                {busy ? "Остановить модель" : "Освободить модель"}
              </Button>
            </div>
            <p className="lab-status caption" role="status" aria-live="polite" aria-busy={busy}>
              {busy && <span aria-hidden="true"><Loader size="s" /></span>}
              <span>{state.progress}{state.percent !== null ? ` · ${state.percent}%` : ""}</span>
            </p>
            {state.error && <p className="field-error" role="alert">{state.error}</p>}
          </section>
          <form className="lab-inputs" onSubmit={run} noValidate>
            <h2>Запрос</h2>
            <p className="caption">Один прогон — только <code>surname</code> и <code>givenNames</code>, без истории чата и без извлечения остальных полей паспорта.</p>
            <p className="caption">Фактические параметры: temperature {LAB_PARAMETERS.temperature}; max_tokens {LAB_PARAMETERS.max_tokens}; response_format <code>json_object</code>; окно модели 4096; таймаут ответа 45 секунд. Скачивание/инициализация — до 10 минут с возможностью остановить.</p>
            <div className="lab-editor">
              <label htmlFor="lab-system">System prompt</label>
              <TextArea id="lab-system" controlRef={systemControl} rows={14} value={system} disabled={running}
                controlProps={{ maxLength: 11000, spellCheck: false, autoComplete: "off", "aria-invalid": Boolean(inputError),
                  "aria-describedby": `lab-system-help${inputError ? " lab-input-error" : ""}` }}
                onUpdate={(value) => { setSystem(value); setInputError(""); }} />
              <p className="caption" id="lab-system-help">По умолчанию — production extractionMessages для пары имени и фамилии, не копия из документации. Ваши правки отправляются как system ровно в этом виде.</p>
              <Button view="flat" disabled={running || system === baseline} onClick={() => {
                if (window.confirm("Заменить изменённый system prompt текущим промптом приложения?")) { setSystem(baseline); setInputError(""); }
              }}>Вернуть промпт приложения</Button>
            </div>
            <div className="lab-editor">
              <label htmlFor="lab-ocr">OCR-текст → user message</label>
              <TextArea id="lab-ocr" controlRef={ocrControl} rows={9} value={text} disabled={running}
                controlProps={{ maxLength: 6000, spellCheck: false, autoComplete: "off", "aria-invalid": Boolean(inputError),
                  "aria-describedby": `lab-ocr-help${inputError ? " lab-input-error" : ""}` }}
                onUpdate={(value) => { setText(value); setInputError(""); }} />
              <p className="caption" id="lab-ocr-help">Вставляйте именно распознанный текст, с переносами и ошибками. Фотография не отправляется. Максимум 6000 символов OCR и 11 000 вместе с system prompt.</p>
              <div className="button-row">
                <Button view="flat" disabled={running} onClick={() => sample(SAMPLE_OCR)}>Пример: одно Latin имя</Button>
                <Button view="flat" disabled={running} onClick={() => sample(FULL_NAME_OCR)}>Пример: имя и отчество Latin</Button>
              </div>
            </div>
            {inputError && <p role="alert" className="field-error" id="lab-input-error">{inputError}</p>}
            {running && <p role="status" className="lab-status caption"><span aria-hidden="true"><Loader size="s" /></span>{state.progress}</p>}
            <div className="button-row">
              <Button view="action" type="submit" disabled={state.phase !== "ready"}>Выполнить запрос</Button>
              {running && <Button view="flat" onClick={stopModel}>Остановить запрос</Button>}
              <Button view="flat" disabled={busy} onClick={() => {
                setText(""); setInputError(""); session.current?.clearResult();
                requestAnimationFrame(() => ocrControl.current?.focus());
              }}>Очистить OCR и результат</Button>
            </div>
            {state.phase !== "ready" && !busy && <p className="caption">Для запроса сначала запустите модель. Загрузка никогда не начинается от ввода текста.</p>}
          </form>
          <section className="lab-results" aria-labelledby="lab-result-title">
            <h2 id="lab-result-title" ref={resultHeading} tabIndex={-1}>Результат последнего прогона</h2>
            {!result ? <p className="caption">Ответа пока нет. После запроса здесь появятся сырой текст и отдельная проверка кода.</p> : <>
              {changedSinceRun && <p role="status" className="flow-notice">Ввод или модель изменены. Ниже — результат прежнего запроса, не текущего текста.</p>}
              <p className="caption">{result.request.modelId} · запрос и проверка {(result.elapsedMs / 1000).toFixed(2)} с · finish_reason: {result.response.finishReason || "не указан"} · вход: {result.response.inputTokens ?? "нет данных"} токенов · выход: {result.response.outputTokens ?? "нет данных"} токенов</p>
              <div className="lab-result-columns">
                <section aria-labelledby="lab-raw-title">
                  <h3 id="lab-raw-title">1. Сырой ответ модели</h3>
                  <p className="caption">До JSON-разбора, исправлений и проверок.</p>
                  <pre className="lab-json" data-testid="raw-response">{result.response.raw || "[пустой ответ]"}</pre>
                </section>
                <section aria-labelledby="lab-guard-title">
                  <h3 id="lab-guard-title">2. Проверяющий код приложения</h3>
                  <p className={result.guard.status === "checked" ? "caption" : "field-error"}>{result.guard.message}</p>
                  <p className="caption">Проверяются только имена на пустом черновике. Подтверждённые значения вашей анкеты и её конфликты здесь не моделируются. Промпт повторно не отправляется; эта проверка не вызывает модель.</p>
                  {result.guard.analysis && <>
                    {result.guard.analysis.proposals.length > 0 && <dl className="lab-proposals">
                      {result.guard.analysis.proposals.map((proposal) => <React.Fragment key={proposal.field}>
                        <dt>{fieldMap[proposal.field].label}</dt>
                        <dd><strong>{proposal.value}</strong><br />Цитата: <code>{proposal.evidence}</code></dd>
                      </React.Fragment>)}
                    </dl>}
                    <ul className="lab-issues">{result.guard.analysis.report.issues.map((issue, index) => <li key={index}>
                      <strong>{issue.severity === "error" ? "Отказ" : "Предупреждение"}{issue.field ? ` · ${issue.field}` : ""}: </strong>{issue.message}
                    </li>)}</ul>
                  </>}
                </section>
              </div>
              <Disclosure className="app-disclosure" size="l" keepMounted summary="Снимок запроса и диагностика">
                <div className="disclosure-body">
                <p className="caption">Только в памяти этой страницы. Не пересылайте реальные личные данные.</p>
                <pre className="lab-json">{JSON.stringify({ request: result.request, parameters: LAB_PARAMETERS, parsed: result.guard.parsed, analysis: result.guard.analysis }, null, 2)}</pre>
                </div>
              </Disclosure>
            </>}
          </section>
        </div>
      </main>
    </div>
  </Provider>;
}
