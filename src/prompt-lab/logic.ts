import { JsonOutputParser } from "@langchain/core/output_parsers";
import { buildContext } from "../assistant";
import { createAssistantPipeline, extractionMessages } from "../assistant-pipeline";
import { initialFlow } from "../flow";
import type { AssistantAnalysis, AssistantInput } from "../types";
import type { ModelId } from "../models";

export const LAB_PARAMETERS = {
  temperature: 0, max_tokens: 500, response_format: { type: "json_object" as const },
} as const;
export const SAMPLE_OCR = `SYNTHETIC DOCUMENT — NOT A REAL PASSPORT
Surname / Фамилия
PRIMEROV
Given names / Имя
АЛЕКСЕЙ ИВАНОВИЧ
ALEKSEI
Nationality
RUS`;
export const FULL_NAME_OCR = SAMPLE_OCR.replace("\nALEKSEI\n", "\nALEKSEI IVANOVICH\n");
export interface LabRequest { modelId: ModelId; systemPrompt: string; ocrText: string }
export interface RawResponse {
  raw: string;
  finishReason: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
}
export interface GuardResult {
  status: "checked" | "parse-error" | "transport-rejected" | "check-error";
  message: string;
  parsed?: unknown;
  analysis?: AssistantAnalysis;
}
export interface LabResult {
  request: LabRequest;
  response: RawResponse;
  guard: GuardResult;
  elapsedMs: number;
}
export function nameInput(text: string): AssistantInput {
  const state = initialFlow(null);
  state.step = 1;
  const context = buildContext(state, "OCR", []);
  context.allowedFields = ["surname", "givenNames"];
  context.currentFields = ["surname", "givenNames"];
  context.fields = context.fields.filter(({ key }) => key === "surname" || key === "givenNames");
  context.focused = "surname";
  return { text, source: "OCR", hint: "fill", context, rules: [], history: [] };
}
export function applicationNamePrompt(): string {
  return extractionMessages(nameInput(""))[0].content;
}
export function requestProblem(request: LabRequest): string {
  if (!request.systemPrompt.trim()) return "Заполните системный промпт.";
  if (!request.ocrText.trim()) return "Вставьте синтетический OCR-текст.";
  if (request.ocrText.length > 6000) return "OCR-текст: не больше 6000 символов.";
  if (request.systemPrompt.length + request.ocrText.length > 11000)
    return "Промпт и текст вместе: не больше 11 000 символов. Это ограничение символов, не точный подсчёт токенов окна 4096.";
  return "";
}
export async function checkRawResponse(request: LabRequest, response: RawResponse): Promise<GuardResult> {
  if (response.finishReason === "length") return {
    status: "transport-rejected", message: "Приложение отклонило бы ответ: достигнут лимит выходных токенов. Сырой ответ сохранён ниже, но поля не принимаются.",
  };
  if (!response.raw.trim()) return { status: "transport-rejected", message: "Приложение отклонило бы пустой ответ." };
  let parsed: unknown;
  try {
    parsed = await new JsonOutputParser().parse(response.raw);
  } catch {
    return { status: "parse-error", message: "LangChain JsonOutputParser не смог разобрать ответ. Это сбой формата до проверки имени." };
  }
  // Use the actual extraction parser -> normalization -> merge -> grounding/validation.
  // The invoker only returns the captured raw response; this check makes NO model/network call.
  const pipeline = createAssistantPipeline(async () => response.raw);
  let analysis: AssistantAnalysis;
  try {
    analysis = await pipeline.invoke(nameInput(request.ocrText), { callbacks: [], tags: [] });
  } catch {
    return { status: "check-error", parsed, message: "Ошибка проверяющего слоя. Сырой ответ оставлен без изменений; поля не приняты." };
  }
  return {
    status: "checked", parsed, analysis,
    message: analysis.proposals.length
      ? "Ниже значения, прошедшие проверяющий слой. Это предложения, не подтверждённые данные и не запись в вашу анкету."
      : "Проверяющий слой не пропустил ни одного значения. Смотрите причины и исходный ответ.",
  };
}
