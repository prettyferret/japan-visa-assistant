import type { WebWorkerMLCEngine } from "@mlc-ai/web-llm";
import type { ModelId } from "../models";
import type { ProgressInfo } from "../types";
import { LAB_PARAMETERS } from "./logic";
import type { LabRequest, RawResponse } from "./logic";

export interface LabTransport {
  load: (progress: (value: ProgressInfo) => void) => Promise<void>;
  run: (request: LabRequest) => Promise<RawResponse>;
  dispose: () => void;
}
export type TransportFactory = (modelId: ModelId) => LabTransport;
export const createLabTransport: TransportFactory = (modelId) => {
  let worker: Worker | null = null;
  let engine: WebWorkerMLCEngine | null = null;
  let closed = false;
  return {
    async load(progress) {
      if (closed) throw new Error("Запуск отменён.");
      if (!navigator.gpu || !(await navigator.gpu.requestAdapter()))
        throw new Error("WebGPU недоступен. Откройте стенд в поддерживаемом настольном браузере. Облачного fallback нет.");
      const { CreateWebWorkerMLCEngine } = await import("@mlc-ai/web-llm");
      if (closed) throw new Error("Запуск отменён.");
      worker = new Worker(new URL("../llm-worker.ts", import.meta.url), { type: "module", name: "visa-prompt-lab" });
      engine = await CreateWebWorkerMLCEngine(worker, modelId, {
        logLevel: "ERROR",
        initProgressCallback: (report) => { if (!closed) progress(report); },
      });
      if (closed) { worker?.terminate(); engine = null; throw new Error("Запуск отменён."); }
    },
    async run(request) {
      const current = engine;
      if (closed || !current) throw new Error("Сначала загрузите модель.");
      await current.resetChat();
      if (closed) throw new Error("Запрос отменён.");
      const response = await current.chat.completions.create({
        ...LAB_PARAMETERS,
        response_format: { ...LAB_PARAMETERS.response_format },
        messages: [
          { role: "system", content: request.systemPrompt },
          { role: "user", content: request.ocrText },
        ],
      });
      const choice = response.choices[0];
      return {
        raw: typeof choice?.message.content === "string" ? choice.message.content : "",
        finishReason: choice?.finish_reason ?? null,
        inputTokens: response.usage?.prompt_tokens ?? null,
        outputTokens: response.usage?.completion_tokens ?? null,
      };
    },
    dispose() {
      closed = true;
      worker?.terminate();
      worker = null;
      engine = null;
    },
  };
};
