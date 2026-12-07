export const countryIds = ["fr", "it", "jp"] as const;
export type CountryId = (typeof countryIds)[number];
export const fieldIds = [
  "country",
  "startDate",
  "endDate",
  "submissionCity",
  "surname",
  "givenNames",
  "birthDate",
  "passportNumber",
  "passportExpiry",
  "occupation",
  "accommodation",
] as const;
export type FieldId = (typeof fieldIds)[number];
export function isFieldId(value: string): value is FieldId {
  return (fieldIds as readonly string[]).includes(value);
}
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export interface FieldMeta {
  key: FieldId;
  label: string;
  question: string;
  group: "Поездка" | "Заявитель" | "Дополнительно";
  type?: "date";
}
export interface FieldState {
  value: string;
  confirmed: boolean;
  source: string;
  evidence: string;
  editVersion?: number;
}
export type Draft = Record<FieldId, FieldState>;
export interface Proposal {
  field: FieldId;
  value: string;
  evidence: string;
  source: string;
  selected?: boolean;
  rule?: "explicit" | "context";
}
export interface Trip {
  schemaVersion: 3;
  country: CountryId;
  submissionCity: string | null;
  startDate: string | null;
  endDate: string | null;
  checked: string[];
  appointmentDate: string | null;
}
export interface ThemeSettings {
  schemaVersion: 1;
  theme: "system" | "light" | "dark";
}
export type StorageState<T> = {
  kind: "ready" | "corrupt" | "future" | "unavailable";
  data: T | null;
  migrated?: boolean;
};
export type Goal = "prepare" | "list";
export type TimingMode = "exact" | "approx" | "unknown";
export interface Timing {
  mode: TimingMode;
  text: string;
}
export type StepIndex = 0 | 1 | 2 | 3;
export type CompletedStatus = "done" | "skipped" | null;
export type FieldErrors = Partial<Record<FieldId | "period", string>>;
export type AssistantIntent = "question" | "fill" | "mixed" | "unclear";
export type AssistantSource = "chat" | "OCR";
export interface ProcessingIssue {
  field?: FieldId | string;
  message: string;
  hint?: string;
  value?: string;
  severity: "error" | "warning";
}
export interface ProcessingReport {
  intent: AssistantIntent;
  source: AssistantSource;
  engine: string;
  method?: "rules" | "llm";
  status?: "processing" | "waiting-model" | "error" | "done" | "cancelled";
  issues: ProcessingIssue[];
  touched?: FieldId[];
  missing: FieldId[];
  filled: Proposal[];
  review: Proposal[];
  unchanged: FieldId[];
  metaChanges: string[];
  step: StepIndex;
  tokens?: {
    input: number;
    output: number;
    contextWindow: number;
    historyMessages: number;
    calls?: number;
  };
}
export interface ParsedInput {
  proposals: Proposal[];
  timing: Partial<Timing> | null;
  goal: Goal | null;
}
export interface FlowState {
  draft: Draft;
  timing: Timing;
  goal: Goal;
  step: StepIndex;
  completed: CompletedStatus[];
  focused: FieldId | "period" | null;
  pending: Proposal[];
  errors: FieldErrors;
  skipped: FieldId[];
  revision: number;
  notice: string;
  report: ProcessingReport | null;
}
export type FlowAction =
  | { type: "FOCUS"; key: FieldId | "period" | null }
  | { type: "NOTICE"; text: string }
  | { type: "GOAL"; goal: Goal }
  | { type: "TIMING"; timing: Partial<Timing>; fromSource?: boolean }
  | { type: "EDIT"; key: FieldId; value: string; touch?: boolean }
  | { type: "CITY"; value: string }
  | { type: "CONFIRM_FIELDS"; keys: FieldId[] }
  | { type: "INPUT_ERROR"; key: FieldId; message: string }
  | {
      type: "SOURCE";
      proposals: Proposal[];
      base?: Draft;
      report?: ProcessingReport;
    }
  | {
      type: "PROCESS";
      proposals: Proposal[];
      base: Draft;
      baseRevision: number;
      parsed?: ParsedInput;
      report: ProcessingReport;
    }
  | { type: "REPORT"; report: ProcessingReport }
  | { type: "SELECT_PROPOSAL"; key: FieldId; selected: boolean }
  | { type: "DISMISS_PROPOSALS"; fields?: FieldId[] }
  | { type: "APPLY_PROPOSALS"; fields?: FieldId[] }
  | { type: "SKIP_FIELD"; key: FieldId }
  | { type: "CLEAR_OCR" }
  | { type: "NEXT" }
  | { type: "SKIP_PERSONAL" }
  | { type: "GO"; step: StepIndex };
export interface Message {
  role: "assistant" | "user";
  text: string;
  kind?: "dialogue" | "status";
}
export type AIStatus = "off" | "loading" | "ready" | "error";
export interface PendingOcr {
  text: string;
  base: Draft;
  epoch: number;
}
export interface ResultSnapshot {
  text: string;
  signature: string;
}
export interface Crop {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface ProgressInfo {
  text: string;
  progress?: number;
}
export interface FieldContext {
  key: FieldId;
  label: string;
  type: "date" | "text" | "country";
  visible: boolean;
  value: string;
  confirmed: boolean;
  error: string;
  help: string;
  required: boolean;
  validation: string;
}
export interface AssistantContext {
  step: StepIndex;
  stepTitle: string;
  stepDescription: string;
  goal: Goal;
  focused: FieldId | null;
  timing: Timing;
  fields: FieldContext[];
  currentFields: FieldId[];
  allowedFields: FieldId[];
  sharedTrip: { country: string; startDate: string; endDate: string };
  capabilities: string;
}
export interface AssistantInput {
  text: string;
  source: AssistantSource;
  hint: AssistantIntent;
  context: AssistantContext;
  rules: Proposal[];
  hasMetaChange?: boolean;
  history?: Message[];
}
export interface AssistantAnalysis {
  intent: AssistantIntent;
  questionField: FieldId | null;
  proposals: Proposal[];
  report: ProcessingReport;
}
