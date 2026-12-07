import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { Draft } from "./types";
import { validateField } from "./draft";
import { applicationFields, applicationErrors, applicationMissing } from "./application-schema";
import type { ApplicationValues } from "./application-schema";

export const templateURL = `${import.meta.env.BASE_URL}forms/japan-visa-application.pdf`;
export const templateSHA256 = "0217f06c20d597a3602673f0c85fbf01fcf27f38e7acdf3ffc43ad4c1eb8591e";
// PDF coordinates in points from bottom-left, on the unmodified official A4 template.
// page, x, baseline y, width. This map is also the field-to-PDF review matrix.
export const applicationPositions: Record<string, readonly [number, number, number, number]> = {
  surname:[0,212,624,336], givenNames:[0,285,603,263], otherNames:[0,94,575,454],
  birthDate:[0,124,552,77], birthPlace:[0,267,552,280], nationality:[0,186,512,362],
  formerNationality:[0,320,492,228], governmentId:[0,254,472,294],
  passportNumber:[0,447,451,98], passportIssuePlace:[0,129,433,268],
  passportIssueDate:[0,473,433,75], passportAuthority:[0,143,413,254], passportExpiry:[0,479,413,69],
  purpose:[0,268,375,280], duration:[0,217,354,87], startDate:[0,412,354,136],
  arrivalPort:[0,174,334,116], airline:[0,412,334,136], accommodation:[0,122,293,283],
  hotelPhone:[0,437,293,111], hotelAddress:[0,132,261,416], previousStays:[0,273,242,275],
  homeAddress:[0,132,191,416], phone:[0,113,171,96], mobile:[0,268,171,93], email:[0,126,152,422],
  occupation:[0,279,133,269], organizationName:[0,122,90,283], organizationPhone:[0,437,90,111],
  organizationAddress:[0,132,58,416], partnerOccupation:[1,66,782,482],
  guarantorName:[1,122,744,283], guarantorPhone:[1,437,744,111], guarantorAddress:[1,132,713,416],
  guarantorBirthDate:[1,153,694,76], guarantorRelationship:[1,210,675,338],
  guarantorOccupation:[1,269,656,279], guarantorNationality:[1,253,637,295],
  inviterName:[1,122,599,283], inviterPhone:[1,437,599,111], inviterAddress:[1,132,568,416],
  inviterBirthDate:[1,153,549,76], inviterRelationship:[1,210,529,338],
  inviterOccupation:[1,269,510,279], inviterNationality:[1,253,492,295],
  remarks:[1,274,473,274], applicationDate:[1,161,141,102],
};
export interface PdfResult { bytes: Uint8Array; missing: string[]; filled: {label:string;value:string}[] }
export async function fillApplication(template: Uint8Array, draft: Draft, application: ApplicationValues, exact: boolean): Promise<PdfResult> {
  // Only the pinned, reviewed blank template can be filled with personal information.
  const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(template).buffer))].map(x=>x.toString(16).padStart(2,"0")).join("");
  if (digest !== templateSHA256) throw new Error("Бланк изменился или повреждён. Заполнение остановлено; нужна проверка шаблона.");
  if (Object.values(applicationErrors(application)).some(Boolean)) throw new Error("Исправьте отмеченные поля анкеты перед подготовкой PDF.");
  const doc = await PDFDocument.load(template);
  if (doc.getPageCount() !== 2) throw new Error("Неверное число страниц официального бланка.");
  const pages=doc.getPages(), font=await doc.embedFont(StandardFonts.Helvetica);
  const values: Record<string,string> = {...application};
  for (const [key,state] of Object.entries(draft)) {
    if (state.confirmed && !validateField(key as keyof Draft,state.value,draft)) values[key]=state.value;
    else values[key]="";
  }
  if (!exact) { values.startDate=""; values.endDate=""; }
  values.nationality="RUSSIAN FEDERATION"; values.purpose="TOURISM";
  if (values.occupation === "OTHER") values.occupation=application.occupationDetails || "";
  else if (application.occupationDetails) values.occupation += values.occupation ? ` / ${application.occupationDetails}` : "";
  if (values.startDate && values.endDate) values.duration=String(Math.round((Date.parse(values.endDate)-Date.parse(values.startDate))/86400000)+1)+" DAYS";
  if (application.passportIssueDate && values.passportExpiry && application.passportIssueDate > values.passportExpiry)
    throw new Error("Дата выдачи паспорта позже окончания срока действия.");
  const dates = new Set(["birthDate","passportExpiry","passportIssueDate","startDate","guarantorBirthDate","inviterBirthDate","applicationDate"]);
  const filled: PdfResult["filled"]=[];
  const labels: Record<string,string> = Object.fromEntries(applicationFields.map(f=>[f.key,f.label]));
  Object.assign(labels,{surname:"Фамилия",givenNames:"Имя",birthDate:"Дата рождения",passportNumber:"Номер паспорта",passportExpiry:"Срок действия паспорта",startDate:"Дата въезда",occupation:"Занятость",accommodation:"Место проживания",nationality:"Гражданство",purpose:"Цель поездки",duration:"Длительность поездки"});
  function draw(key:string, text:string) {
    if (!text) return;
    if (!/^[\x20-\x7e]+$/.test(text)) throw new Error(`${labels[key] || key}: используйте английскую латиницу. Автоматического перевода нет.`);
    const [page,left,y,availableWidth]=applicationPositions[key];
    const x=left+2, width=availableWidth-2;
    let size=9;
    while (size>7 && font.widthOfTextAtSize(text,size)>width) size-=0.25;
    if (font.widthOfTextAtSize(text,size)>width) throw new Error(`${labels[key] || key}: текст не помещается в графу бланка. Сократите допустимым образом или уточните формат; текст не обрезан.`);
    pages[page].drawText(text,{x,y,size,font,color:rgb(0,0,0)});
    filled.push({label:labels[key] || key,value:text});
  }
  for (const prefix of ["guarantor","inviter"]) {
    if (application[`${prefix}Mode`] !== "DETAILS") {
      for (const key of Object.keys(values).filter(k=>k.startsWith(prefix) && k!==`${prefix}Mode`)) values[key]="";
      if (application[`${prefix}Mode`] === "NONE") values[`${prefix}Name`]="NO";
    }
  }
  for (const key of Object.keys(applicationPositions)) {
    let value=values[key] || "";
    if (value && dates.has(key)) value=value.split("-").reverse().join("/");
    draw(key,value);
  }
  function tick(page:number,x:number,y:number) {
    pages[page].drawLine({start:{x,y},end:{x:x+7,y:y+7},thickness:0.9});
    pages[page].drawLine({start:{x:x+7,y},end:{x,y:y+7},thickness:0.9});
  }
  if (application.sex) { tick(0,application.sex === "Male" ? 115.5 : 173,532.5); filled.push({label:"Пол",value:application.sex}); }
  const maritalX:Record<string,number>={Single:332,Married:391,Widowed:459,Divorced:525};
  if (application.maritalStatus) { tick(0,maritalX[application.maritalStatus],532.5); filled.push({label:"Семейное положение",value:application.maritalStatus}); }
  const passportX:Record<string,number>={Diplomatic:188,Official:246,Ordinary:313,Other:368};
  if (application.passportType) { tick(0,passportX[application.passportType],451.5); filled.push({label:"Тип паспорта",value:application.passportType}); }
  for (const [prefix,y] of [["guarantor",694],["inviter",549]] as const) {
    if (application[`${prefix}Mode`]==="DETAILS" && application[`${prefix}Sex`]) tick(1,application[`${prefix}Sex`]==="Male"?329:387,y-1);
  }
  [442,427,400,373,336,321].forEach((y,i)=>{
    const answer=application[`legal${i}`];
    if (answer) { tick(1,answer === "Yes"?504:541,y-1); filled.push({label:labels[`legal${i}`],value:answer}); }
  });
  if (application.legalDetails && Array.from({length:6},(_,i)=>application[`legal${i}`]).includes("Yes")) {
    const words=application.legalDetails.trim().split(/\s+/), lines:string[]=[];
    let line="";
    for (const word of words) { const next=line ? `${line} ${word}`:word; if (font.widthOfTextAtSize(next,9)>460) {if(!line)throw new Error("Пояснения: слишком длинное слово.");lines.push(line);line=word;}else line=next; }
    if (line)lines.push(line);
    if (lines.length>4 || lines.some(l=>font.widthOfTextAtSize(l,9)>460))throw new Error("Пояснения не помещаются в бланк; сократите текст без потери смысла.");
    lines.forEach((line,i)=>pages[1].drawText(line,{x:76,y:273-i*11,size:9,font}));
  }
  const missing=applicationMissing(draft,application,exact);
  if (missing.length) for (const page of pages) page.drawText("DRAFT / INCOMPLETE - REVIEW REQUIRED", {x:65,y:823,size:8,font,color:rgb(0.65,0.12,0.1)});
  doc.setTitle("Japan visa application — prepared for applicant review");
  doc.setAuthor("");doc.setSubject("Applicant must review, print and sign personally");
  return {bytes:await doc.save(),missing,filled};
}
