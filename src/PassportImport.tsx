import React, { lazy, Suspense } from "react";
import { Button, Loader } from "./ui";
import { InfoHelp } from "./InfoHelp";
import { ProcessingDetails } from "./ProcessingDetails";
import { ProposalReview } from "./ProposalReview";
import { passportKeys } from "./flow";
import { validateField } from "./draft";
import type OcrPanelType from "./OcrPanel";
import type { AIStatus, FlowAction, FlowState } from "./types";
const Reader=lazy(()=>import("./OcrPanel"));
type ReaderProps=Omit<React.ComponentProps<typeof OcrPanelType>,"children">;

/** One shared passport source; manual fields live in their Accordion groups. */
export function PassportImport({flow,dispatch,reader,busy,model,onManual,onRetry,reviewRef}: {
  flow:FlowState;dispatch:(a:FlowAction)=>void;reader:ReaderProps;busy:boolean;
  model:{state:AIStatus;label:string;download:string;percent:number|null;pending:boolean;error:string;origin:string|null;onContinue:()=>void};
  onManual:()=>void;onRetry?:()=>void;reviewRef:React.RefObject<HTMLElement|null>;
}) {
  const known=passportKeys.filter(key=>flow.draft[key].value);
  const confirmed=known.filter(key=>flow.draft[key].confirmed&&!validateField(key,flow.draft[key].value,flow.draft)).length;
  return <section ref={reviewRef} tabIndex={-1} className="passport-import" aria-label="Импорт загранпаспорта" data-qa="passport-import">
    <h3>Заполнить из загранпаспорта</h3>
    <p>Один файл заполнит личные и паспортные данные. Проверьте распознанные значения в обоих блоках ниже или заполните их вручную.</p>
    <Suspense fallback={<p role="status">Открываем обработку документа…</p>}>
      <Reader {...reader} inline>
        {model.pending && <div className="model-consent" role="status">
          <div className="heading-with-help"><h4>Продолжить извлечение</h4><InfoHelp label="Модель для извлечения"><p>Текст прочитан локально. Для предложения полей нужна {model.label} ({model.download}) с Hugging Face/GitHub. Без облачного inference; скачивание ресурсов только по согласию. Ручные поля доступны независимо от загрузки.</p></InfoHelp></div>
          <Button className="passport-action" qa="passport-continue-extraction" view="outlined" onClick={model.onContinue} disabled={busy||model.state==="loading"}>{model.state==="loading"?"Готовим модель…":model.state==="ready"?"Повторить извлечение":`Загрузить ${model.label} (${model.download}) и извлечь сведения`}</Button>
          <Button view="flat" onClick={onManual} disabled={busy}>Продолжить вручную</Button>
          {model.state==="loading"&&<div className="model-status-line" role="status"><Loader size="s"/>{model.origin==="cache"?"Запускаем из кэша":"Загружаем модель"}{model.percent===null?"…":` · ${model.percent}%`}</div>}
          {model.error&&<p className="field-error" role="alert">Извлечение не выполнено. Повторите попытку или заполните поля вручную.</p>}
        </div>}
        {!busy&&flow.report?.source==="OCR"&&<ProcessingDetails report={flow.report} validation={flow.errors}/>}
      </Reader>
    </Suspense>
    {onRetry&&!model.pending&&!busy&&<Button className="passport-action" view="outlined" onClick={onRetry}>Повторить извлечение</Button>}
    <ProposalReview flow={flow} dispatch={dispatch} fields={passportKeys} busy={busy} title="Изменения сведений паспорта"/>
    {known.length>0&&<p role="status">Подтверждено {confirmed} из {passportKeys.length} поддерживаемых полей</p>}
  </section>;
}
