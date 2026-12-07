import React from "react";
import { Button, Loader, Select, Disclosure } from "./ui";
import { InfoHelp } from "./InfoHelp";
import { inferenceDebugEnabled } from "./inference-debug";
import { isModelId, modelInfo, modelOptions } from "./models";
import type { ModelId } from "./models";
import type { AIStatus } from "./types";

export type ModelCacheUIState = "checking" | "missing" | "unavailable" | "loading" | "ready" | "failed" | "paused" | "manual";
interface Props {
  status: AIStatus;
  selected: ModelId;
  origin: "manual" | "cache" | null;
  cacheState: ModelCacheUIState;
  percent: number | null;
  progress: string;
  error: string;
  busy: boolean;
  onSelect: (id: ModelId) => void;
  onStart: () => void;
}
export function ModelPanel({ status, selected, origin, cacheState, percent, progress, error, busy, onSelect, onStart }: Props) {
  const ready = status === "ready", loading = status === "loading";
  const checking = !ready && !loading && cacheState === "checking";
  const info = modelInfo(selected);
  const cacheText = cacheState === "checking" ? "Проверяем кэш без скачивания."
    : cacheState === "loading" ? "Полный кэш найден. Запускаем модель на GPU без скачивания ресурсов."
    : cacheState === "ready" && origin === "cache" ? "Модель автоматически запущена из кэша. Автозапуск пока экспериментальный."
    : cacheState === "missing" ? "Полного кэша нет. Скачивание — только по кнопке."
    : cacheState === "unavailable" ? "Кэш недоступен для проверки. Можно загрузить модель вручную."
    : cacheState === "failed" ? "Автозапуск остановлен без скачивания. Доступна ручная загрузка."
    : cacheState === "paused" ? "После очистки сеанса автозапуск приостановлен до перезагрузки."
    : cacheState === "manual" ? "Запуск по нажатию кнопки." : "";
  return (
    <div className="model-status" aria-label="Состояние локальной модели">
      {inferenceDebugEnabled() && <p className="field-error" role="note">Включён debug: консоль может содержать введённые данные. Только синтетика.</p>}
      <div className="model-status-line" role="status" aria-busy={loading || checking}>
        {(loading || checking) && <div aria-hidden="true"><Loader size="s" /></div>}
        <strong>{ready ? "Модель готова" : loading ? origin === "cache" ? "Запускаем модель…" : "Загружаем модель…"
          : checking ? "Проверяем кэш…" : status === "error" ? "Модель недоступна" : "Без LLM · простой разбор"}</strong>
        {ready && origin === "cache" && <span className="caption">автозапуск · эксперимент</span>}
      </div>
      {loading && <p className="caption model-progress" role="status" aria-label="Прогресс загрузки модели">
        {origin === "cache" ? "Из кэша" : "Загрузка"}{percent === null ? " · готовим обработку на устройстве" : ` · ${percent}%`}
      </p>}
      {error && <p className="field-error" role="alert">Не удалось запустить модель. Продолжайте вручную или повторите загрузку в настройках.</p>}
      <Disclosure className="model-settings app-disclosure" size="l" keepMounted summary="Настройки модели">
        <div className="disclosure-body model-settings-content">
        <div className="label-with-help"><label id="model-choice-label">Модель на устройстве</label><InfoHelp label="Модель на устройстве" qa="help-model"><p>{info.note}</p><p>{cacheText}</p><p>Ресурсы ({info.download}) — с Hugging Face/GitHub только по согласию; обработка данных на устройстве, облачного fallback нет.</p>{progress && <p>{progress}</p>}{error && <p>{error}</p>}</InfoHelp></div>
        <Select aria-labelledby="model-choice-label" value={[selected]} disabled={busy || loading}
          options={modelOptions.map((option) => ({ value: option.id, content: `${option.label} · ${option.download}` }))}
          onUpdate={(values) => { const id = values[0]; if (isModelId(id) && id !== selected) onSelect(id); }} />
        {!ready && <Button view="outlined" onClick={onStart} disabled={loading || busy}>
          {loading ? "Загрузка…" : status === "error" ? "Повторить загрузку модели" : `Загрузить ${info.label} (${info.download})`}
        </Button>}
        </div>
      </Disclosure>
    </div>
  );
}
