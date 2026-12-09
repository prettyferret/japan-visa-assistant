import React, {useMemo, useState} from "react";
import {createClient} from "@supabase/supabase-js";
import {prebuiltAppConfig} from "@mlc-ai/web-llm";
import {TextInput} from "@gravity-ui/uikit";
import {Provider, Button, Disclosure, Select, TextArea} from "./ui";
import {addSystemInstructions, configColumns, configTable, supabaseSettings} from "./ai-config";
import type {AiConfig} from "./ai-config";
import {intentMessages, extractionMessages} from "./assistant-pipeline";
import {buildContext} from "./assistant";
import {initialFlow} from "./flow";
import type {AssistantInput} from "./types";

const catalog = prebuiltAppConfig.model_list;
const sample: AssistantInput = {
  source: "chat", text: "Еду с 5 по 12 апреля", hint: "unclear", rules: [],
  context: buildContext(initialFlow(null), "chat", []),
};

export default function AiAdmin() {
  const settings = supabaseSettings();
  const [client] = useState(() => settings ? createClient(settings.url, settings.key, {
    auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false},
  }) : null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [draft, setDraft] = useState<AiConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const options = useMemo(() => catalog.map(model => ({value:model.model_id, content:model.model_id})), []);
  const selected = catalog.find(model => model.model_id === draft?.model_id);

  async function login(event: React.FormEvent) {
    event.preventDefault();
    if (!client || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const {data, error: loginError} = await client.auth.signInWithPassword({email: email.trim(), password});
      if (loginError || !data.user) throw new Error("Не удалось войти. Проверьте адрес и пароль.");
      const membership = await client.from("visa_ai_config_admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
      if (membership.error || !membership.data) throw new Error("У аккаунта нет доступа к настройкам.");
      const published = await client.from(configTable).select(configColumns).eq("id", 1).single();
      if (published.error) throw new Error("Не удалось прочитать опубликованные настройки.");
      setDraft(published.data);
    } catch (problem) {
      await client.auth.signOut({scope:"local"});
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

  return <Provider theme="light" lang="ru"><main className="ai-admin">
    <a href={`${import.meta.env.BASE_URL}#/trip`}>Визовый помощник</a>
    <h1>Настройки ИИ</h1>
    {!client ? <p role="status">Supabase не настроен. Приложение использует настройки сборки.</p> : !draft ?
      <form className="ai-admin-form" onSubmit={login}>
        <div><label htmlFor="admin-email">Почта администратора</label><TextInput id="admin-email" type="email" autoComplete="username" value={email} onUpdate={setEmail} disabled={busy}/></div>
        <div><label htmlFor="admin-password">Пароль</label><TextInput id="admin-password" type="password" autoComplete="current-password" value={password} onUpdate={setPassword} disabled={busy}/></div>
        <Button type="submit" view="action" disabled={busy || !email.trim() || !password}>Войти</Button>
      </form> :
      <form className="ai-admin-form" onSubmit={publish}>
        <p>Публикация изменяет настройки для новых сеансов. Промпты доступны на чтение всем — не добавляйте секреты или анкетные данные.</p>
        <div><label id="admin-model-label">Модель WebLLM</label><Select aria-labelledby="admin-model-label" filterable value={[draft.model_id]} options={options} disabled={busy}
          onUpdate={values => {if (values[0]) setDraft({...draft, model_id: values[0]});}}/></div>
        {selected ? <p className="caption">Оценка видеопамяти из каталога: {selected.vram_required_MB == null ? "не указана" : `${selected.vram_required_MB} МБ`}. Совместимость и размер скачивания не проверяются.</p> : <p role="status">Модель отсутствует в текущем каталоге. Выберите другую.</p>}
        <div><label htmlFor="intent-prompt">Системные инструкции · намерение</label><TextArea id="intent-prompt" minRows={3} controlProps={{maxLength:4000}} value={draft.intent_prompt} disabled={busy} onUpdate={value => setDraft({...draft,intent_prompt:value})}/></div>
        <div><label htmlFor="extraction-prompt">Системные инструкции · извлечение</label><TextArea id="extraction-prompt" minRows={3} controlProps={{maxLength:4000}} value={draft.extraction_prompt} disabled={busy} onUpdate={value => setDraft({...draft,extraction_prompt:value})}/></div>
        <Disclosure summary="Предпросмотр на вымышленном примере">
          <p>Вход: {sample.text}. Модель не запускается. Базовые правила и JSON-контракт остаются в коде.</p>
          <h2>Намерение</h2><pre>{addSystemInstructions(intentMessages(sample)[0].content, draft.intent_prompt)}</pre>
          <h2>Извлечение</h2><pre>{addSystemInstructions(extractionMessages(sample)[0].content, draft.extraction_prompt)}</pre>
        </Disclosure>
        <div className="button-row"><Button type="submit" view="action" disabled={busy || !selected}>Опубликовать</Button>
          <Button type="button" view="flat" disabled={busy} onClick={() => {
            setDraft(null); setNotice(""); setError(""); setBusy(true);
            void client.auth.signOut({scope:"local"}).finally(() => setBusy(false));
          }}>Выйти</Button></div>
      </form>}
    {error && <p role="alert" className="field-error">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </main></Provider>;
}
