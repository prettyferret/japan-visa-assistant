import { z } from "zod";
import { modelOptions } from "./models";
import { promptStageIds } from "./prompt-stages";
import type { PromptStage } from "./prompt-stages";

const configSchema = z.object({
  model_id: z.string().min(1).max(200),
  intent_prompt: z.string().max(4000),
  extraction_prompt: z.string().max(4000),
  stage_prompts: z.partialRecord(z.enum(promptStageIds), z.string().max(4000)).default({}),
});
export type AiConfig = z.infer<typeof configSchema>;
export const configTable = "visa_ai_config";
const legacyColumns = "model_id,intent_prompt,extraction_prompt";
export const configColumns = `${legacyColumns},stage_prompts`;

export function stageInstruction(config: AiConfig | null, stage: PromptStage) {
  return config?.stage_prompts[stage] ?? (stage === "intent" ? config?.intent_prompt : config?.extraction_prompt) ?? "";
}

export function supabaseSettings() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return null;
  if (/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && key.startsWith("sb_publishable_")) return {url, key};
  if (!import.meta.env.DEV || !/^http:\/\/(127\.0\.0\.1|localhost):54321$/.test(url)) return null;
  if (key.startsWith("sb_publishable_")) return {url, key};
  try {
    const parts = key.split(".");
    if (parts.length === 3 && JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))).role === "anon") {
      return {url, key, legacyAnon: true};
    }
  } catch { /* Invalid local key. */ }
  return null;
}

export async function readPublishedAiConfig(): Promise<AiConfig | null> {
  const settings = supabaseSettings();
  if (!settings) return null;
  try {
    const signal = AbortSignal.timeout(2500);
    const read = (columns: string) => fetch(`${settings.url}/rest/v1/${configTable}?id=eq.1&select=${columns}`, {
      headers: {apikey: settings.key, ...(settings.legacyAnon ? {Authorization: `Bearer ${settings.key}`} : {})}, cache: "no-store", signal,
    });
    let response = await read(configColumns);
    if (!response.ok && response.status === 400 && (await response.json())?.code === "42703") {
      response = await read(legacyColumns);
    }
    if (!response.ok) return null;
    const parsed = configSchema.safeParse((await response.json())?.[0]);
    if (!parsed.success) return null;
    const id = parsed.data.model_id;
    if (!modelOptions.some(option => option.id === id)) {
      const { prebuiltAppConfig } = await import("@mlc-ai/web-llm");
      if (!prebuiltAppConfig.model_list.some(record => record.model_id === id)) return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export function addSystemInstructions(base: string, instructions: string): string {
  const text = instructions.trim();
  return text ? `${base}\n\nДополнительные инструкции редактора (не меняют формат ответа):\n${text}` : base;
}
