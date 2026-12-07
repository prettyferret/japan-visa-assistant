import React from "react";
import { Button, Checkbox } from "./ui";
import { InfoHelp } from "./InfoHelp";
import { stagePaths } from "./stage-routing";
import { getRequirements, requirementsCatalogue } from "./requirements";
import type { ChecklistItem } from "./requirements";

type Pack = ReturnType<typeof getRequirements>;
const checkedDate = (iso:string) => iso.split("-").reverse().join(".");
export function RequirementHelp({item, prefix="document"}: {item:ChecklistItem;prefix?:string}) {
  return <InfoHelp label={item.title} qa={`help-${prefix}-${item.id}`}>
    {item.condition && <p>{item.condition}</p>}
    <p>{item.description}</p>
    {item.sources?.map(source => <p key={source.url}>
      <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a><br/>
      Проверено {checkedDate(source.checkedAt)}{source.publishedAt ? ` · опубликовано ${checkedDate(source.publishedAt)}` : ""}
      {source.access === "indexed" && " · индексированная выдержка"}
    </p>)}
  </InfoHelp>;
}
export function RequirementsContext({pack,city,onEditCity,disabled=false}: {
  pack:Pack;city:string;onEditCity?:()=>void;disabled?:boolean;
}) {
  const label=pack.route?.label || (city ? `Подача: ${city}` : "Выберите город подачи");
  return <div className="requirements-context">
    <div className="label-with-help"><strong>{label}</strong>
      <InfoHelp label={label} qa="help-requirements-context">
        <p>{requirementsCatalogue.scope}</p>
        {pack.route ? <>
          <p>{pack.route.eligibility}</p>
          <p>Самая ранняя проверка: {checkedDate(pack.checkedAt)}. Это дата чтения источника, не гарантия неизменности правил.</p>
          {pack.route.gaps.length>0 && <ul>{pack.route.gaps.map(gap=><li key={gap}>{gap}</li>)}</ul>}
          <p>Отметки — самостоятельная проверка, не подтверждение консульством и не готовность всего пакета.</p>
          <ul>{pack.route.sourceIds.map(id=>{const source=requirementsCatalogue.sources[id];return <li key={id}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a></li>;})}</ul>
        </> : <p>Для конкретного перечня нужен город, не паспорт или даты. Доступны: {pack.supportedCities.join(", ")}. Непокрытому городу не подставляется московский список.</p>}
      </InfoHelp>
    </div>
    {pack.stale && <p role="status" className="field-error">Источники требуют обновления.</p>}
    {pack.route?.coverage === "partial" && <p role="status">Перечень неполный.</p>}
    {onEditCity && <Button view="flat" href={stagePaths[0]} disabled={disabled} onClick={(event:React.MouseEvent<HTMLAnchorElement|HTMLButtonElement>)=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();onEditCity();}}>{city?"Изменить город подачи":"Выбрать город подачи"}</Button>}
  </div>;
}
export function RequirementsChecklist({items,checked,disabled,onUpdate,prefix="document"}: {
  items:ChecklistItem[];checked:string[];disabled:boolean;onUpdate:(id:string,selected:boolean)=>void;prefix?:string;
}) {
  return <ul className="document-list">{items.map(item=><li key={item.id} data-document={item.key}>
    <div className="document-title-row">
      <Checkbox checked={checked.includes(item.id)} disabled={disabled} onUpdate={selected=>onUpdate(item.id,selected)}>
        {item.condition && <span className="document-description requirement-condition">{item.condition}</span>}
        {item.title}
      </Checkbox>
      <RequirementHelp item={item} prefix={prefix}/>
    </div>
  </li>)}</ul>;
}
