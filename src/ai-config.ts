import { z } from "zod";
import { DEFAULT_MODEL, modelOptions } from "./models";

const configSchema = z.object({
  model_id: z.string().min(1).max(200),
  intent_prompt: z.string().max(4000),
  extraction_prompt: z.string().max(4000),
});
export type AiConfig = z.infer<typeof configSchema>;
export const defaultAiConfig: AiConfig = { model_id: DEFAULT_MODEL, intent_prompt: "", extraction_prompt: "" };
export const configTable = "visa_ai_config";
export const configColumns = "model_id,intent_prompt,extraction_prompt";

export function supabaseSettings() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  return /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url ?? "") && url && key?.startsWith("sb_publishable_") ? {url, key} : null;
}

export async function readPublishedAiConfig(): Promise<AiConfig | null> {
  const settings = supabaseSettings();
  if (!settings) return null;
  try {
    const response = await fetch(`${settings.url}/rest/v1/${configTable}?id=eq.1&select=${configColumns}`, {
      headers: {apikey: settings.key}, cache: "no-store", signal: AbortSignal.timeout(2500),
    });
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
