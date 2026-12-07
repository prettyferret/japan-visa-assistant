import React, { useEffect, useRef, useState } from "react";
import { Button, Loader, Checkbox, Disclosure } from "./ui";
import { InfoHelp, compactLabel } from "./InfoHelp";
import { emptyApplication } from "./application-schema";
import type { ApplicationValues } from "./application-schema";
import type { FlowState } from "./types";
import type { PdfResult } from "./application-pdf";

type Snapshot = PdfResult & {signature:string; previews:string[]};
export function ApplicationResult({flow, values, confirmed, signature, disabled, onEdit}: {
  flow:FlowState;values:ApplicationValues;confirmed:boolean;signature:string;disabled:boolean;onEdit:()=>void;
}) {
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const [reviewed,setReviewed]=useState(false);
  const controller=useRef<AbortController|null>(null), urls=useRef<string[]>([]), current=useRef(signature), mounted=useRef(true);
  current.current=signature;
  const valid=!!snapshot && snapshot.signature===signature && !disabled;
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;controller.current?.abort();urls.current.forEach(URL.revokeObjectURL);};},[]);
  useEffect(()=>{setReviewed(false);controller.current?.abort();},[signature]);
  async function build() {
    if(disabled||busy)return;
    const startSignature=signature;
    controller.current?.abort();const abort=new AbortController();controller.current=abort;
    setBusy(true);setError("");setReviewed(false);setSnapshot(null);
    urls.current.forEach(URL.revokeObjectURL);urls.current=[];
    try {
      const {fillApplication,templateURL}=await import("./application-pdf");
      const response=await fetch(templateURL,{signal:abort.signal,cache:"no-store"});
      if(!response.ok)throw new Error("Не удалось загрузить локальный бланк. Повторите попытку.");
      const bytes=new Uint8Array(await response.arrayBuffer());abort.signal.throwIfAborted();
      const result=await fillApplication(bytes,flow.draft,confirmed?values:emptyApplication(),flow.timing.mode==="exact");
      abort.signal.throwIfAborted();
      const {renderApplicationPreview}=await import("./pdf-preview");
      const blobs=await renderApplicationPreview(result.bytes,abort.signal);
      if(!mounted.current||abort.signal.aborted||current.current!==startSignature)return;
      const previews=blobs.map(blob=>URL.createObjectURL(blob));urls.current=previews;
      setSnapshot({...result,signature:startSignature,previews});
    } catch(e) {
      if(mounted.current&&!abort.signal.aborted)setError(e instanceof Error?e.message:"Не удалось подготовить PDF. Данные не изменены.");
    } finally {if(mounted.current&&controller.current===abort)setBusy(false);}
  }
  function download() {
    if(!valid||!snapshot||!reviewed)return;
    const blob=new Blob([Uint8Array.from(snapshot.bytes).buffer],{type:"application/pdf"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download=snapshot.missing.length?"japan-visa-application-DRAFT.pdf":"japan-visa-application.pdf";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="application-result" aria-label="Анкета PDF">
    <div className="heading-with-help"><h3>Анкета PDF</h3><InfoHelp label="Анкета PDF" qa="help-pdf"><p>Официальный бланк заполнен на подтверждённых сведениях. Сверьте обе страницы; это не поданное заявление.</p><p>Два экземпляра, собственноручная подпись и фото — после печати. PDF и предпросмотр только в памяти до скачивания. Скачанный файл останется на устройстве и может содержать личные данные.</p><p>Неподтверждённые дополнительные графы не переносятся в файл. Черновик с пропусками нужно дополнить до подачи.</p></InfoHelp></div>
    {!confirmed&&<p role="status">Дополнительные графы ещё не подтверждены.</p>}
    {snapshot&&!valid&&<p role="status">PDF устарел — подготовьте заново.</p>}
    {error&&<p role="alert" className="field-error">{error}</p>}
    <Button className="application-action" view="action" disabled={disabled||busy||(valid&&!reviewed)} onClick={valid&&reviewed?download:build}>
      {busy?"Готовим PDF и обе страницы…":valid&&reviewed?`Скачать ${snapshot?.missing.length?"черновик ":""}PDF`:valid?"Сверьте страницы ниже":snapshot||error?"Обновить предпросмотр PDF":"Подготовить PDF и предпросмотр"}
    </Button>
    {busy&&<div className="model-status-line" role="status"><Loader size="s"/> Заполняем локально… <Button view="flat" onClick={()=>{controller.current?.abort();setBusy(false);setError("Подготовка отменена. Можно повторить.");}}>Отменить</Button></div>}
    {valid&&snapshot&&<>
      <div className="heading-with-help"><h4>{snapshot.missing.length?"Черновик — есть незаполненные графы":"Данные перенесены — сверьте перед печатью"}</h4><InfoHelp label="Готовность анкеты"><p>Заполненные графы не гарантируют полноту пакета или получение визы. Неприменимые графы оформляются по официальной инструкции; пропуски нужно проверить. Подпись и фото не добавлены.</p></InfoHelp></div>
      {snapshot.previews.map((url,i)=><figure key={url} className="pdf-page"><figcaption>Страница {i+1} из 2</figcaption><img src={url} alt={`Предпросмотр заполненной визовой анкеты, страница ${i+1}`} /></figure>)}
      <div className="pdf-review"><Checkbox checked={reviewed} onUpdate={setReviewed}>Я сверил(а) обе страницы; пропуски в черновике нужно заполнить до подачи</Checkbox></div>
      <Disclosure className="app-disclosure" size="l" keepMounted summary="Текстовые сведения для сверки"><dl className="disclosure-body">{snapshot.filled.map((f,i)=><React.Fragment key={i}><dt>{f.label}</dt><dd>{f.value}</dd></React.Fragment>)}</dl></Disclosure>
      <h4>Нужно уточнить в анкете</h4>
      {snapshot.missing.length?<ul>{snapshot.missing.map((label,i)=><li key={i}>{compactLabel(label)}</li>)}</ul>:<p>Пропусков в поддерживаемых графах нет.</p>}
    </>}
    <Button className="application-back" view="flat" onClick={onEdit}>Вернуться к полям анкеты</Button>
  </section>;
}
