import React, {useEffect, useState} from "react";
import {ArrowLeft} from "@gravity-ui/icons";
import {createClient} from "@supabase/supabase-js";
import type {SupabaseClient} from "@supabase/supabase-js";
import {TextInput} from "@gravity-ui/uikit";
import {Button, Disclosure, TextArea} from "./ui";
import {addSystemInstructions, configColumns, configTable, stageInstruction, supabaseSettings} from "./ai-config";
import {AdminModelCatalog, catalog} from "./AdminModelCatalog";
import type {ModelMetrics} from "./AdminModelCatalog";
import {promptStageIds, promptStages} from "./prompt-stages";
import type {PromptStage} from "./prompt-stages";
import type {AiConfig} from "./ai-config";
import {cityValidationMessages, extractionMessages, intentMessages, tripDurationMessages} from "./assistant-pipeline";
import {buildContext} from "./assistant";
import {initialFlow} from "./flow";
import type {AssistantInput} from "./types";


const sample: AssistantInput = {
  source: "chat", text: "Еду с 5 по 12 апреля", hint: "unclear", rules: [],
  context: buildContext(initialFlow(null), "chat", []),
};

function previewPrompt(stage: PromptStage) {
  const withFields = (source: AssistantInput["source"], allowedFields: AssistantInput["context"]["allowedFields"], text: string) =>
    extractionMessages({...sample, source, text, context:{...sample.context, allowedFields,
      fields: sample.context.fields.filter(field => allowedFields.includes(field.key))}})[0].content;
  switch (stage) {
    case "intent": return intentMessages(sample)[0].content;
    case "extract": return withFields("chat", ["accommodation"], "Живу в отеле Example");
    case "passportNames": return withFields("OCR", ["surname","givenNames"], "Surname BROWN; Given names ALEX");
    case "tripDates": return withFields("chat", ["startDate","endDate"], sample.text);
    case "tripDuration": return tripDurationMessages("Еду на неделю")[0].content;
    case "cityExtraction": return withFields("chat", ["submissionCity"], "Подаюсь в Москве");
    case "cityValidation": return cityValidationMessages("Москва")[0].content;
  }
}

function createAdminAuth() {
  const settings = supabaseSettings();
  if (!settings) return null;
  const storageKey = `visa-admin-session:${settings.url}`;
  let storage: Storage | undefined;
  try { storage = window.sessionStorage; storage.getItem(storageKey); }
  catch { storage = undefined; }
  const client = createClient(settings.url, settings.key, {
    auth: {storage, storageKey, persistSession: Boolean(storage), autoRefreshToken: false, detectSessionInUrl: false},
  });
  return {client, async signOut() {
    try { await client.auth.signOut({scope:"local"}); }
    finally { storage?.removeItem(storageKey); }
  }};
}

async function fetchAdmin(client: SupabaseClient, userId: string) {
  const membership = await client.from("visa_ai_config_admins").select("user_id").eq("user_id", userId).maybeSingle();
  if (membership.error || !membership.data) throw new Error("У аккаунта нет доступа к настройкам.");
  const published = await client.from(configTable).select(configColumns).eq("id", 1).single();
  if (published.error) throw new Error(published.error.code === "42703" ? "Требуется миграция настроек этапов ИИ." : "Не удалось прочитать опубликованные настройки.");
  const storedMetrics = await client.from("visa_model_metrics").select("model_id,weights_bytes,parameters_billions,mmlu_pro_score,weights_source,parameters_source,benchmark_source");
  return {draft:published.data, metrics:storedMetrics.data ?? [], metricsUnavailable:Boolean(storedMetrics.error)};
}

export default function AiAdmin() {
  const [auth] = useState(createAdminAuth);
  const client = auth?.client;
  const [restoring, setRestoring] = useState(Boolean(auth));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [draft, setDraft] = useState<AiConfig | null>(null);
  const [metrics, setMetrics] = useState<ModelMetrics[]>([]);
  const [metricsUnavailable, setMetricsUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const selected = catalog.find(model => model.model_id === draft?.model_id);

  useEffect(() => {
    if (!auth) return;
    let active = true;
    const restore = async () => {
      try {
        const {data, error} = await auth.client.auth.getSession();
        if (error) throw new Error("Не удалось восстановить сеанс. Войдите снова.");
        if (!data.session || !active) return;
        const verified = await auth.client.auth.getUser();
        if (verified.error || !verified.data.user) throw new Error("Не удалось подтвердить сеанс. Войдите снова.");
        const admin = await fetchAdmin(auth.client, verified.data.user.id);
        if (!active) return;
        setDraft(admin.draft); setMetrics(admin.metrics); setMetricsUnavailable(admin.metricsUnavailable);
      } catch (problem) {
        if (!active) return;
        await auth.signOut().catch(() => undefined);
        if (active) setError(problem instanceof Error ? problem.message : "Не удалось восстановить сеанс.");
      } finally { if (active) setRestoring(false); }
    };
    void restore();
    return () => { active = false; void auth.client.auth.dispose(); };
  }, [auth]);

  async function login(event: React.FormEvent) {
    event.preventDefault();
    if (!auth || !client || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const {data, error: loginError} = await client.auth.signInWithPassword({email: email.trim(), password});
      if (loginError || !data.user) throw new Error("Не удалось войти. Проверьте адрес и пароль.");
      const admin = await fetchAdmin(client, data.user.id);
      setDraft(admin.draft); setMetrics(admin.metrics); setMetricsUnavailable(admin.metricsUnavailable);
    } catch (problem) {
      await auth.signOut().catch(() => undefined);
      setError(problem instanceof Error ? problem.message : "Не удалось войти.");
    } finally { setPassword(""); setBusy(false); }
  }

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    if (!client || !draft || !selected || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await client.from(configTable).update(draft).eq("id", 1).select(configColumns).single();
      if (result.error || !result.data) throw new Error();
      setDraft(result.data);
      setNotice("Настройки опубликованы. Посетители увидят их при следующем открытии страницы.");
    } catch { setError("Не удалось опубликовать. Проверьте доступ и соединение. Черновик остался в этой вкладке."); }
    finally { setBusy(false); }
  }

  return <section className="surface ai-admin">
    <header className="ai-admin-header">
      <Button href={`${import.meta.env.BASE_URL}#/trip`} view="outlined">
        <span className="ai-admin-back-label"><ArrowLeft width={16} height={16} aria-hidden="true" />К визовому помощнику</span>
      </Button>
      <h1>Настройки ИИ</h1>
    </header>
    {!client ? <p role="status">Supabase не настроен. Приложение использует настройки сборки.</p> : restoring ? <p role="status">Проверяем сеанс…</p> : !draft ?
      <form className="ai-admin-form ai-admin-login" onSubmit={login}>
        <div className="field"><label htmlFor="admin-email">Почта администратора</label><TextInput id="admin-email" size="xl" type="email" autoComplete="username" value={email} onUpdate={setEmail} disabled={busy}/></div>
        <div className="field"><label htmlFor="admin-password">Пароль</label><TextInput id="admin-password" size="xl" type="password" autoComplete="current-password" value={password} onUpdate={setPassword} disabled={busy}/></div>
        <Button type="submit" view="action" disabled={busy || !email.trim() || !password}>Войти</Button>
      </form> :
      <form className="ai-admin-form ai-admin-editor" onSubmit={publish}>
        <p>Публикация изменяет настройки для новых сеансов. Промпты доступны на чтение всем — не добавляйте секреты или анкетные данные.</p>
        {metricsUnavailable && <p className="caption">Метрики из базы недоступны; показаны только данные каталога.</p>}
        <AdminModelCatalog selected={draft.model_id} disabled={busy} metrics={metrics} onSelect={model_id => setDraft({...draft,model_id})}/>
        {!selected && <p role="status">Модель отсутствует в текущем каталоге. Выберите другую.</p>}
        <section className="ai-admin-section" aria-labelledby="admin-prompts-title">
          <h2 id="admin-prompts-title">Системные инструкции</h2>
          <p className="caption">Базовые правила, контекст и JSON-контракт остаются в коде. Предпросмотр использует вымышленные данные и не запускает модель.</p>
          {promptStageIds.map(stage => <Disclosure key={stage} size="l" summary={promptStages[stage]}>
            <div className="ai-admin-form">
              <div className="field"><label htmlFor={`prompt-${stage}`}>Дополнительные инструкции · {promptStages[stage]}</label>
                <TextArea id={`prompt-${stage}`} minRows={3} controlProps={{maxLength:4000}} value={stageInstruction(draft,stage)} disabled={busy}
                  onUpdate={value => setDraft({...draft,stage_prompts:{...draft.stage_prompts,[stage]:value}})}/></div>
              <Disclosure size="l" summary="Предпросмотр системного промпта"><pre>{addSystemInstructions(previewPrompt(stage),stageInstruction(draft,stage))}</pre></Disclosure>
            </div>
          </Disclosure>)}
        </section>
        <div className="button-row"><Button type="submit" view="action" disabled={busy || !selected}>Опубликовать</Button>
          <Button type="button" view="flat" disabled={busy} onClick={() => {
            setDraft(null); setNotice(""); setError(""); setBusy(true);
            void auth.signOut().catch(() => undefined).finally(() => setBusy(false));
          }}>Выйти</Button></div>
      </form>}
    {error && <p role="alert" className="field-error">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
