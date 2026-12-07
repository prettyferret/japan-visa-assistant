import type { Draft } from "./types";
import { validateField } from "./draft";
import { validDate, today } from "./storage";

export const occupations = [
  ["STUDENT", "Студент"], ["EMPLOYED", "Работаю по найму"],
  ["SELF-EMPLOYED", "ИП / самозанятый"], ["UNEMPLOYED", "Не работаю"],
  ["RETIRED", "Пенсионер"], ["OTHER", "Другое"],
] as const;
export const legalQuestions = [
  "Были ли вы осуждены за преступление или правонарушение в какой-либо стране?",
  "Были ли вы приговорены к лишению свободы на год или более (включая условный срок)?",
  "Были ли вы депортированы или выдворены за нарушение визовых или иных правил?",
  "Были ли вы осуждены за правонарушение, связанное с наркотиками (включая условный срок)?",
  "Занимались ли вы проституцией, её организацией или связанной с ней деятельностью?",
  "Совершали ли вы торговлю людьми либо подстрекали или помогали её совершению?",
];
export interface ApplicationField {
  key: string; label: string; group: string; type?: "date" | "email";
  options?: readonly (readonly [string, string])[]; optional?: boolean;
}
export const applicationFields: ApplicationField[] = [
  {key:"otherNames",label:"Другие / прежние имена (или NONE)",group:"Личные сведения"},
  {key:"birthPlace",label:"Место рождения: город, регион, страна",group:"Личные сведения"},
  {key:"sex",label:"Пол по документу",group:"Личные сведения",options:[["Male","Мужской"],["Female","Женский"]]},
  {key:"maritalStatus",label:"Семейное положение",group:"Личные сведения",options:[["Single","Не состою в браке"],["Married","Состою в браке"],["Widowed","Вдовец / вдова"],["Divorced","В разводе"]]},
  {key:"formerNationality",label:"Прежнее / иное гражданство (или NONE)",group:"Личные сведения"},
  {key:"governmentId",label:"Государственный идентификатор (при наличии)",group:"Личные сведения",optional:true},
  {key:"passportType",label:"Тип загранпаспорта",group:"Паспорт",options:[["Ordinary","Обычный"],["Diplomatic","Дипломатический"],["Official","Служебный"],["Other","Другой"]]},
  {key:"passportIssuePlace",label:"Место выдачи паспорта",group:"Паспорт"},
  {key:"passportIssueDate",label:"Дата выдачи паспорта",group:"Паспорт",type:"date"},
  {key:"passportAuthority",label:"Орган выдачи паспорта",group:"Паспорт"},
  {key:"arrivalPort",label:"Порт / аэропорт въезда в Японию",group:"Поездка и проживание"},
  {key:"airline",label:"Авиакомпания / судно",group:"Поездка и проживание"},
  {key:"hotelPhone",label:"Телефон отеля / места проживания",group:"Поездка и проживание"},
  {key:"hotelAddress",label:"Адрес отеля / места проживания",group:"Поездка и проживание"},
  {key:"previousStays",label:"Прошлые поездки в Японию: даты и длительность (или NONE)",group:"Поездка и проживание"},
  {key:"homeAddress",label:"Адрес проживания в РФ",group:"Контакты"},
  {key:"phone",label:"Телефон",group:"Контакты"},
  {key:"mobile",label:"Мобильный телефон (при наличии)",group:"Контакты",optional:true},
  {key:"email",label:"Электронная почта",group:"Контакты",type:"email"},
  {key:"occupationDetails",label:"Профессия / должность (для «Другое» — обязательно)",group:"Работа или учёба",optional:true},
  {key:"organizationName",label:"Название работодателя / учебного заведения (или NONE)",group:"Работа или учёба"},
  {key:"organizationPhone",label:"Телефон работодателя / учебного заведения (или NONE)",group:"Работа или учёба"},
  {key:"organizationAddress",label:"Адрес работодателя / учебного заведения (или NONE)",group:"Работа или учёба"},
  {key:"partnerOccupation",label:"Занятость супруга / супруги (необязательно)",group:"Работа или учёба",optional:true},
  ...(["guarantor", "inviter"] as const).flatMap((prefix): ApplicationField[] => {
    const group = prefix === "guarantor" ? "Гарант / контакт в Японии" : "Приглашающее лицо в Японии";
    return [
      {key:`${prefix}Mode`,label:prefix === "guarantor" ? "Есть ли гарант / контакт в Японии?" : "Есть ли приглашающее лицо?",group,options:[["NONE","Нет — указать NO"],["DETAILS","Есть — введу сведения"]]},
      ...[["Name","Имя"],["Phone","Телефон"],["Address","Адрес"],["Relationship","Отношение к заявителю"],["Occupation","Занятость"],["Nationality","Гражданство и статус пребывания"]].map(([suffix,label]) => ({key:`${prefix}${suffix}`,label,group})),
      {key:`${prefix}BirthDate`,label:"Дата рождения",group,type:"date"},
      {key:`${prefix}Sex`,label:"Пол",group,options:[["Male","Мужской"],["Female","Женский"]]},
    ];
  }),
  {key:"remarks",label:"Особые обстоятельства (необязательно)",group:"Юридические вопросы",optional:true},
  ...legalQuestions.map((label,i) => ({key:`legal${i}`,label,group:"Юридические вопросы",options:[["Yes","Да"],["No","Нет"]] as const})),
  {key:"legalDetails",label:"Пояснения при ответе «Да»",group:"Юридические вопросы",optional:true},
  {key:"applicationDate",label:"Дата заявления (не подставляется автоматически)",group:"Юридические вопросы",type:"date"},
];
export type ApplicationValues = Record<string, string>;
export const emptyApplication = (): ApplicationValues => Object.fromEntries(applicationFields.map(f => [f.key, ""]));
export function visibleApplicationField(field: ApplicationField, values: ApplicationValues): boolean {
  for (const prefix of ["guarantor", "inviter"]) {
    if (field.key.startsWith(prefix) && field.key !== `${prefix}Mode`) return values[`${prefix}Mode`] === "DETAILS";
  }
  return field.key !== "legalDetails" || legalQuestions.some((_,i) => values[`legal${i}`] === "Yes");
}
export function applicationErrors(values: ApplicationValues): Record<string,string> {
  const errors: Record<string,string> = {};
  for (const f of applicationFields) {
    const value = values[f.key]?.trim() || "";
    if (!visibleApplicationField(f, values) || !value) continue;
    if (f.options && !f.options.some(([v])=>v===value)) errors[f.key]="Выберите значение из списка.";
    else if (f.type === "date" && (!validDate(value) || value.startsWith("0000-"))) errors[f.key]="Укажите корректную календарную дату.";
    else if (f.type === "date" && f.key !== "applicationDate" && value > today()) errors[f.key]="Дата не может быть в будущем.";
    else if (!/^[\x20-\x7e]+$/.test(value)) errors[f.key]="Заполните на английском латиницей. Автоматического перевода нет.";
    else if (value.length>500) errors[f.key]="Не больше 500 символов.";
    else if (f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) errors[f.key]="Проверьте адрес почты.";
  }
  return errors;
}
export function applicationMissing(draft: Draft, values: ApplicationValues, exact: boolean): string[] {
  const keys = ["surname","givenNames","birthDate","passportNumber","passportExpiry","occupation","accommodation"] as const;
  const result = keys.filter(k=>!draft[k].confirmed || !!validateField(k,draft[k].value,draft)).map(k=>({surname:"Фамилия",givenNames:"Имя",birthDate:"Дата рождения",passportNumber:"Номер паспорта",passportExpiry:"Срок паспорта",occupation:"Род занятости",accommodation:"Название места проживания"}[k]));
  if (!draft.submissionCity.confirmed || !["Москва", "Санкт-Петербург"].includes(draft.submissionCity.value)) result.push("Город подачи");
  if (!exact || !["startDate","endDate"].every(k=>draft[k as "startDate"].confirmed && !validateField(k as "startDate",draft[k as "startDate"].value,draft))) result.push("Точные даты поездки");
  for (const f of applicationFields) {
    if (!visibleApplicationField(f,values)) continue;
    if ((!f.optional || f.key === "occupationDetails" && draft.occupation.value === "OTHER" || f.key === "legalDetails" && legalQuestions.some((_,i)=>values[`legal${i}`]==="Yes")) && !values[f.key]?.trim()) result.push(f.label);
  }
  return result;
}
