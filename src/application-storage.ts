import {z} from "zod";
import {fieldIds, type FlowState, type Trip} from "./types";
import {applicationFields, applicationErrors, emptyApplication, type ApplicationValues} from "./application-schema";
import {initialFlow} from "./flow";
import {validateField} from "./draft";

export const APPLICATION_KEY="visa-helper.application.demo";
const coreSchema=z.object(Object.fromEntries(fieldIds.map(key=>[key,z.object({value:z.string().max(6000),confirmed:z.boolean()}).strict()]))).strict();
const extraSchema=z.object(Object.fromEntries(applicationFields.map(field=>[field.key,z.string().max(500)]))).strict();
const schema=z.object({schemaVersion:z.literal(1),profile:z.literal("demo"),core:coreSchema,
  application:extraSchema,applicationConfirmed:z.boolean(),studentEligible:z.boolean()}).strict();
export interface SavedApplication {
  schemaVersion:1;profile:"demo";
  core:Record<(typeof fieldIds)[number],{value:string;confirmed:boolean}>;
  application:ApplicationValues;applicationConfirmed:boolean;studentEligible:boolean;
}
export type ApplicationStorage={kind:"ready"|"corrupt"|"future"|"unavailable";data:SavedApplication|null};
export function loadApplication():ApplicationStorage {
  try {
    const raw=localStorage.getItem(APPLICATION_KEY);
    if(raw===null)return {kind:"ready",data:null};
    if(raw.length>100_000)return {kind:"corrupt",data:null};
    const value:unknown=JSON.parse(raw);
    if(value&&typeof value==="object"&&"schemaVersion" in value&&typeof value.schemaVersion==="number"&&value.schemaVersion>1)return {kind:"future",data:null};
    const parsed=schema.safeParse(value);
    return parsed.success?{kind:"ready",data:parsed.data as SavedApplication}:{kind:"corrupt",data:null};
  } catch(error) {return {kind:error instanceof SyntaxError?"corrupt":"unavailable",data:null};}
}
export function snapshotApplication(flow:FlowState,application:ApplicationValues,applicationConfirmed:boolean,studentEligible:boolean):SavedApplication {
  // Deliberately omit source/evidence, file, OCR, chat, pending suggestions, errors and PDF.
  return {schemaVersion:1,profile:"demo",core:Object.fromEntries(fieldIds.map(key=>[key,{value:flow.draft[key].value,confirmed:flow.draft[key].confirmed}])) as SavedApplication["core"],
    application:Object.fromEntries(applicationFields.map(field=>[field.key,application[field.key]??""])),applicationConfirmed,studentEligible};
}
export function saveApplication(value:SavedApplication):boolean {
  try {const parsed=schema.safeParse(value);if(!parsed.success)return false;const raw=JSON.stringify(parsed.data);if(raw.length>100_000)return false;localStorage.setItem(APPLICATION_KEY,raw);return true;}catch{return false;}
}
export function deleteApplication():boolean {
  try {localStorage.removeItem(APPLICATION_KEY);return true;}catch{return false;}
}
export function restoreApplication(trip:Trip|null|undefined,saved:SavedApplication|null):{
  flow:FlowState;application:ApplicationValues;confirmed:boolean;studentEligible:boolean;
} {
  const flow=initialFlow(trip);
  if(!saved)return {flow,application:emptyApplication(),confirmed:false,studentEligible:false};
  for(const key of fieldIds) {
    if(key==="country")continue;
    flow.draft[key]={...flow.draft[key],value:saved.core[key].value,confirmed:false,source:"Сохранённый ввод",evidence:""};
  }
  for(const key of fieldIds) {
    if(key!=="country")flow.draft[key].confirmed=saved.core[key].confirmed&&!validateField(key,flow.draft[key].value,flow.draft);
  }
  const application={...saved.application};
  const confirmed=saved.applicationConfirmed&&Object.keys(applicationErrors(application)).length===0;
  const tripKeys=["submissionCity","startDate","endDate"] as const;
  if(flow.draft.submissionCity.confirmed&&tripKeys.every(key=>!flow.draft[key].value||flow.draft[key].confirmed))flow.completed[0]="done";
  const studentEligible=saved.studentEligible&&flow.draft.occupation.value==="STUDENT";
  return {flow,application,confirmed,studentEligible};
}
