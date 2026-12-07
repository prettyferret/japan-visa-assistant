import React, { useEffect, useState } from "react";
import { Select, Accordion } from "./ui";
import { DateInput } from "./date-input";
import { InfoHelp, compactLabel } from "./InfoHelp";
import { applicationFields, visibleApplicationField } from "./application-schema";
import type { ApplicationValues } from "./application-schema";
import type { FieldId, FieldErrors } from "./types";
const coreGroups:Record<string,FieldId[]>={"Личные сведения":["surname","givenNames","birthDate"],"Паспорт":["passportNumber","passportExpiry"],"Поездка и проживание":["accommodation"]};

export function ApplicationFields({values, errors, onChange, onFormatError,renderCore,coreErrors={},revealPassport=0}: {
  values: ApplicationValues; errors: Record<string,string>;
  onChange: (key:string, value:string)=>void;
  onFormatError: (key:string, message:string)=>void;
  renderCore?:(key:FieldId)=>React.ReactNode;
  coreErrors?:FieldErrors;revealPassport?:number;
}) {
  const [expanded, setExpanded] = useState<string[]>([]);
  useEffect(() => {
    const invalidGroups = [...applicationFields.filter(field => errors[field.key] && visibleApplicationField(field, values)).map(field => field.group), ...Object.entries(coreGroups).filter(([,keys])=>keys.some(key=>coreErrors[key])).map(([group])=>group)];
    setExpanded(previous => {
      const next = [...new Set([...previous, ...invalidGroups])];
      return next.length === previous.length ? previous : next;
    });
  }, [errors, values, coreErrors]);
  useEffect(()=>{if(revealPassport>0)setExpanded(previous=>[...new Set([...previous,"Личные сведения","Паспорт"])]);},[revealPassport]);
  return <section className="application-fields" aria-label="Дополнительные графы визовой анкеты">
    <div className="heading-with-help"><h3>Данные для анкеты</h3><InfoHelp label="Как заполнить анкету" qa="help-application"><p>Заполняйте на английском латиницей, без перевода и вымышленных сведений. NONE — только при фактическом отсутствии. «Далее» подтверждает блок, пропуски допустимы только для черновика. Загрузка загранпаспорта над формой предлагает поддерживаемые значения сразу для личных сведений и паспорта. Проверьте их в обоих блоках. Остальные графы заполняются вручную; помощник пока работает с базовыми полями.</p><p>Гражданство: RUSSIAN FEDERATION. Цель: TOURISM. Certificate of Eligibility не заполняется — это туристическая, не долгосрочная виза.</p></InfoHelp></div>
    <Accordion multiple value={expanded} onUpdate={setExpanded} size="xl" view="top-bottom" arrowPosition="end" ariaLevel={4} ariaLabel="Группы данных визовой анкеты" className="application-accordion">
    {[...new Set(applicationFields.map(f=>f.group))].map((group, index) => {
      const fields = applicationFields.filter(f=>f.group===group && visibleApplicationField(f, values));
      return <Accordion.Item key={group} value={group} keepMounted className="application-group" qa={`application-group-${index}`}
        summary={group}>
        <div className="application-group-body">
        <div className="draft-fields">
          {coreGroups[group]?.map(key=>renderCore?.(key))}{fields.map(field => {
          const id=`application-${field.key}`, error=errors[field.key];
          return <div className="draft-field" key={field.key}>
            <div className="label-with-help"><label id={`${id}-label`} htmlFor={id}>{compactLabel(field.label)}</label>
              <InfoHelp label={compactLabel(field.label)} qa={`help-${id}`}>
                <p>{field.label}</p>
                <p>{field.type === "date" ? "Введите ДД.ММ.ГГГГ или выберите календарём; дата не подставляется автоматически." : "Заполните известными сведениями на английском, без выдуманного значения или автоперевода."}</p>
                <p>{field.optional ? "Можно оставить пустым, если неприменимо." : "Пропуск допустим в черновике; перед подачей сведения нужно уточнить."}</p>
                {group === "Юридические вопросы" && <p>Ответьте лично. Пустой ответ не означает «Нет», модель эти ответы не заполняет. При «Да» нужны пояснения. Подпись — вручную после печати.</p>}
              </InfoHelp>
            </div>
            {field.options ? <Select id={id} hasClear aria-labelledby={`${id}-label`} value={values[field.key] ? [values[field.key]] : []}
              placeholder="Не указано" aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}
              options={field.options.map(([value,content])=>({value,content}))} onUpdate={v=>onChange(field.key,v[0] || "")} />
              : field.type === "date" ? <DateInput id={id} label={field.label} value={values[field.key] || ""}
                invalid={!!error} describedBy={error ? `${id}-error` : undefined} onUpdate={v=>onChange(field.key,v)}
                onDirty={() => onChange(field.key,values[field.key] || "")}
                onFormatError={message => onFormatError(field.key,message)} />
              : <input id={id} className="app-native-input" autoComplete="off" type={field.type || "text"}
                value={values[field.key] || ""} maxLength={500} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}
                onChange={e=>onChange(field.key,e.target.value)} />}
            {error && <p id={`${id}-error`} role="alert" className="field-error">{error}</p>}
          </div>;
        })}</div>
        </div>
      </Accordion.Item>;
    })}
    </Accordion>
  </section>;
}
