import type { WebWorkerMLCEngine } from "@mlc-ai/web-llm";
import type { Runnable } from "@langchain/core/runnables";
import type { AssistantInput, AssistantAnalysis, ProgressInfo } from "./types";
import { DEFAULT_MODEL, modelInfo } from "./models";
import type { ModelId } from "./models";
export const MODEL = DEFAULT_MODEL;
export interface LocalClient {
  load(progress: (report: ProgressInfo) => void): Promise<void>;
  analyze(input: AssistantInput): Promise<AssistantAnalysis>;
  dispose(): void;
}
import { LocalModelError } from "./errors";
import { debugInference } from "./inference-debug";
export function createLocalClient(
  modelId: ModelId = DEFAULT_MODEL,
  cacheOnly = false,
): LocalClient {
  let worker: Worker | null = null,
    engine: WebWorkerMLCEngine | null = null,
    pipeline: Runnable<AssistantInput, AssistantAnalysis> | null = null,
    closed = false,
    inFlight = false;
  let usage: Array<{ input: number; output: number }> = [];
  let historyMessages = 0;
  return {
    async load(progress) {
      if (!navigator.gpu || !(await navigator.gpu.requestAdapter()))
        throw new LocalModelError(
          "WebGPU недоступен. Контролы остаются доступны, облачного fallback нет.",
        );
      const [{ CreateWebWorkerMLCEngine }, { createAssistantPipeline }] =
        await Promise.all([
          import("@mlc-ai/web-llm"),
          import("./assistant-pipeline"),
        ]);
      if (closed) throw new LocalModelError("Загрузка отменена.");
      worker = new Worker(new URL("./llm-worker.ts", import.meta.url), {
        type: "module",
        name: cacheOnly ? "visa-cache-only" : "visa-model",
      });
      engine = await CreateWebWorkerMLCEngine(worker, modelId, {
        initProgressCallback: progress,
      });
      if (closed) {
        worker?.terminate();
        throw new LocalModelError("Загрузка отменена.");
      }
      pipeline = createAssistantPipeline(async (messages, stage) => {
        historyMessages = Math.max(historyMessages, Math.max(0, messages.length - 2));
        debugInference("request", { stage, model: modelId, messages });
        const current = engine;
        if (!current || closed)
          throw new LocalModelError("Модель не загружена.");
        await current.resetChat();
        const result = await current.chat.completions.create({
          messages,
          temperature: 0,
          max_tokens: stage === "intent" ? 100 : 500,
          response_format: { type: "json_object" },
        });
        debugInference("raw response", {
          stage,
          model: modelId,
          response: result.choices[0].message.content,
          finishReason: result.choices[0].finish_reason,
          usage: result.usage,
        });
        if (result.usage)
          usage.push({
            input: result.usage.prompt_tokens,
            output: result.usage.completion_tokens,
          });
        if (result.choices[0].finish_reason === "length")
          throw new LocalModelError(
            "Ответ модели обрезан по лимиту. Выберите меньший фрагмент или заполните контролами.",
          );
        const text = result.choices[0].message.content;
        if (typeof text !== "string" || !text.trim())
          throw new LocalModelError("Модель вернула пустой ответ.");
        return text;
      });
    },
    async analyze(input) {
      const current = pipeline;
      if (!current || closed)
        throw new LocalModelError("Сначала загрузите локальную модель.");
      if (
        input.text.length > 6000 ||
        input.text.length + JSON.stringify(input.context).length > 11000
      )
        throw new LocalModelError(
          "Сообщение и контекст слишком длинные для этой модели. Выберите меньший фрагмент.",
        );
      if (inFlight)
        throw new LocalModelError("Предыдущий запрос ещё обрабатывается.");
      inFlight = true;
      usage = [];
      historyMessages = 0;
      const bounded = {
        ...input,
        history: input.source === "chat" ? (input.history || []).slice(-4) : [],
      };
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        const output = await Promise.race([
          current.invoke(bounded, { callbacks: [], tags: [] }),
          new Promise<never>((_, reject) => {
            timeout = setTimeout(() => {
              closed = true;
              worker?.terminate();
              worker = null;
              engine = null;
              pipeline = null;
              reject(
                new LocalModelError(
                  "Модель не ответила за 45 секунд. Продолжайте контролами или загрузите её заново.",
                  true,
                ),
              );
            }, 45000);
          }),
        ]);
        output.report.engine = `${modelInfo(modelId).label} · локальный LangChain`;
        output.report.method = "llm";
        if (usage.length)
          output.report.tokens = {
            input: Math.max(...usage.map((call) => call.input)),
            output: usage.reduce((sum, call) => sum + call.output, 0),
            contextWindow: 4096,
            historyMessages,
            calls: usage.length,
          };
        debugInference("validated result", output);
        return output;
      } catch (error) {
        debugInference("error", {
          name: error instanceof Error ? error.name : "Unknown",
          message: error instanceof Error ? error.message : "Ошибка pipeline",
        });
        throw error;
      } finally {
        inFlight = false;
        clearTimeout(timeout);
      }
    },
    dispose() {
      closed = true;
      worker?.terminate();
      worker = null;
      engine = null;
      pipeline = null;
    },
  };
}
