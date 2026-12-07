import React from "react";
import { Button, Checkbox } from "./ui";
import { InfoHelp } from "./InfoHelp";
import { fieldMap } from "./draft";
import { countryName } from "./data";
import type { FieldId, FlowAction, FlowState } from "./types";

export function ProposalReview({flow,dispatch,fields,busy,targetRef,title="Сверка изменений"}: {
  flow:FlowState;dispatch:(action:FlowAction)=>void;fields?:FieldId[];busy:boolean;
  targetRef?:React.RefObject<HTMLElement|null>;title?:string;
}) {
  const pending=flow.pending.filter(p=>!fields||fields.includes(p.field));
  if(!pending.length)return null;
  return <section ref={targetRef} tabIndex={-1} className="proposals" aria-label={title}>
    <h3>{title}</h3>
    {pending.map(proposal=><div className="proposal" key={proposal.field}>
      <Checkbox checked={proposal.selected} onUpdate={selected=>dispatch({type:"SELECT_PROPOSAL",key:proposal.field,selected})}>
        <strong>{fieldMap[proposal.field].label}</strong>
        <span className="proposal-change">{proposal.field==="country"?countryName(flow.draft[proposal.field].value):flow.draft[proposal.field].value||"Не заполнено"} → {proposal.field==="country"?countryName(proposal.value):proposal.value}</span>
      </Checkbox>
      <InfoHelp label={`Источник изменения: ${fieldMap[proposal.field].label}`}><p>{proposal.source}</p><blockquote>{proposal.evidence}</blockquote></InfoHelp>
      {flow.errors[proposal.field]&&<p className="field-error">{flow.errors[proposal.field]}</p>}
    </div>)}
    <Button view="outlined" disabled={busy||!pending.some(p=>p.selected)} onClick={()=>dispatch({type:"APPLY_PROPOSALS",fields})}>Применить выбранные изменения</Button>
    <Button view="flat" disabled={busy} onClick={()=>dispatch({type:"DISMISS_PROPOSALS",fields})}>Отклонить</Button>
  </section>;
}
