import React, {useState} from "react";
import {TextInput} from "@gravity-ui/uikit";
import {ModelType, prebuiltAppConfig} from "@mlc-ai/web-llm";
import {Button} from "./ui";

export const catalog = prebuiltAppConfig.model_list;
export interface ModelMetrics {
  model_id: string;
  weights_bytes: number | null;
  parameters_billions: number | null;
  mmlu_pro_score: number | null;
  weights_source: string | null;
  parameters_source: string | null;
  benchmark_source: string | null;
}
function metric(value: string | null, source: string | null) {
  if (value === null) return "—";
  return source?.startsWith("https://") ? <a href={source} target="_blank" rel="noreferrer">{value}</a> : value;
}
const columns = {id:"Модель", size:"Веса", params:"Параметры", vram:"VRAM", score:"MMLU-Pro"} as const;
type Sort = keyof typeof columns;

export function AdminModelCatalog({selected, disabled, metrics, onSelect}: {selected:string; disabled:boolean; metrics:ModelMetrics[]; onSelect:(id:string)=>void}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{key:Sort; descending:boolean}>({key:"id",descending:false});
  const byModel = new Map(metrics.map(row => [row.model_id, row]));
  const rows = catalog.filter(model => model.model_id.toLowerCase().includes(query.trim().toLowerCase())).map(model => ({model, data:byModel.get(model.model_id)}));
  const number = ({model, data}:typeof rows[number], key:Exclude<Sort,"id">) =>
    (key === "vram" ? model.vram_required_MB : key === "size" ? data?.weights_bytes :
      key === "params" ? data?.parameters_billions : data?.mmlu_pro_score) ?? undefined;
  rows.sort((a,b) => {
    const {key,descending} = sort;
    if (key === "id") return a.model.model_id.localeCompare(b.model.model_id) * (descending ? -1 : 1);
    const av = number(a,key), bv = number(b,key);
    if (av === undefined) return bv === undefined ? 0 : 1;
    if (bv === undefined) return -1;
    return (av-bv) * (descending ? -1 : 1);
  });
  return <section className="ai-admin-section" aria-labelledby="model-catalog">
    <h2 id="model-catalog">Каталог WebLLM</h2>
    <p className="caption">Выбрано: {selected}. Размер весов — сумма файлов весов, не VRAM и не полный трафик. Оценки MMLU-Pro — опубликованные оценки исходных моделей Qwen, не замеры WebLLM или визового сценария. «—» означает, что проверенного значения нет.</p>
    <label htmlFor="admin-model-search">Поиск модели</label>
    <TextInput id="admin-model-search" value={query} onUpdate={setQuery} size="xl" />
    <p className="caption" aria-live="polite">Найдено: {rows.length} из {catalog.length}</p>
    <div className="ai-admin-table-scroll" tabIndex={0} role="region" aria-label="Таблица моделей WebLLM">
      <table className="ai-admin-table"><thead><tr>
        {(Object.entries(columns) as [Sort,string][]).map(([key,label]) => <th scope="col" key={key} aria-sort={sort.key === key ? sort.descending ? "descending" : "ascending" : undefined}>
          <Button type="button" view="flat" size="s" onClick={() => setSort({key,descending:sort.key === key && !sort.descending})}>{label}</Button></th>)}
        <th scope="col">Особенности</th><th scope="col">Выбор</th>
      </tr></thead><tbody>
        {rows.map(({model,data}) => <tr key={model.model_id} className={selected === model.model_id ? "ai-admin-selected" : undefined}>
          <th scope="row"><a href={model.model} target="_blank" rel="noreferrer">{model.model_id}</a></th>
          <td>{metric(data?.weights_bytes == null ? null : `≈ ${(data.weights_bytes / 1e9).toFixed(2)} ГБ`, data?.weights_source ?? null)}</td>
          <td>{metric(data?.parameters_billions == null ? null : `${data.parameters_billions} млрд`, data?.parameters_source ?? null)}</td>
          <td>{model.vram_required_MB === undefined ? "—" : `${model.vram_required_MB} МБ`}</td>
          <td>{metric(data?.mmlu_pro_score == null ? null : String(data.mmlu_pro_score), data?.benchmark_source ?? null)}</td>
          <td>{[model.model_type === ModelType.embedding ? "Embeddings" : model.model_type === ModelType.VLM ? "Vision" : "Чат", model.low_resource_required ? "Low resource" : "", ...(model.required_features ?? [])].filter(Boolean).join(" · ")}</td>
          <td><Button type="button" size="s" view={selected === model.model_id ? "outlined" : "flat"} disabled={disabled || model.model_type === ModelType.embedding} aria-pressed={selected === model.model_id} aria-label={`Выбрать ${model.model_id}`} onClick={() => onSelect(model.model_id)}>{selected === model.model_id ? "Выбрано" : "Выбрать"}</Button></td>
        </tr>)}
        {!rows.length && <tr><td colSpan={7}>Модели не найдены.</td></tr>}
      </tbody></table>
    </div>
  </section>;
}
