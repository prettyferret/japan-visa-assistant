import { isRecord } from "./types";
import type { ModelId } from "./models";

export type ModelCacheStatus = "complete" | "missing" | "unavailable";
export const MODEL_CACHES = ["webllm/config", "webllm/model", "webllm/wasm"] as const;

/** No fetch/add. Read only small JSON metadata; enumerate keys, not weight bodies. */
export async function inspectModelCache(modelId: ModelId, signal?: AbortSignal): Promise<ModelCacheStatus> {
  try {
    signal?.throwIfAborted();
    if (typeof caches === "undefined") return "unavailable";
    const names = await caches.keys();
    signal?.throwIfAborted();
    if (!MODEL_CACHES.every((name) => names.includes(name))) return "missing";
    const { prebuiltAppConfig } = await import("@mlc-ai/web-llm");
    signal?.throwIfAborted();
    if (prebuiltAppConfig.useIndexedDBCache) return "unavailable";
    const record = prebuiltAppConfig.model_list.find((item) => item.model_id === modelId);
    if (!record) return "missing";
    let base = record.model.endsWith("/") ? record.model : `${record.model}/`;
    if (!base.includes("/resolve/")) base += "resolve/main/";
    const baseUrl = new URL(base).href;
    const modelStore = await caches.open(MODEL_CACHES[1]);
    signal?.throwIfAborted();
    const wasmStore = await caches.open(MODEL_CACHES[2]);
    signal?.throwIfAborted();
    const modelKeys = new Set((await modelStore.keys()).map((request) => request.url));
    signal?.throwIfAborted();
    const wasmKeys = new Set((await wasmStore.keys()).map((request) => request.url));
    signal?.throwIfAborted();
    const manifestUrl = new URL("tensor-cache.json", baseUrl).href;
    if (!modelKeys.has(manifestUrl) || !wasmKeys.has(record.model_lib)) return "missing";
    const configResponse = await caches.match(new URL("mlc-chat-config.json", baseUrl).href, { cacheName: MODEL_CACHES[0] });
    signal?.throwIfAborted();
    const manifestResponse = await modelStore.match(manifestUrl);
    signal?.throwIfAborted();
    if (!configResponse?.ok || !manifestResponse?.ok) return "missing";
    const config: unknown = await configResponse.json();
    signal?.throwIfAborted();
    const manifest: unknown = await manifestResponse.json();
    signal?.throwIfAborted();
    if (!isRecord(config) || !Array.isArray(config.tokenizer_files) ||
      !isRecord(manifest) || !Array.isArray(manifest.records) || !manifest.records.length) return "missing";
    const tokenizer = config.tokenizer_files.includes("tokenizer.json") ? "tokenizer.json"
      : config.tokenizer_files.includes("tokenizer.model") ? "tokenizer.model" : null;
    if (!tokenizer || !modelKeys.has(new URL(tokenizer, baseUrl).href)) return "missing";
    const complete = manifest.records.every((entry: unknown) => {
      if (!isRecord(entry) || typeof entry.dataPath !== "string") return false;
      const url = new URL(entry.dataPath, baseUrl).href;
      return url.startsWith(baseUrl) && modelKeys.has(url);
    });
    return complete ? "complete" : "missing";
  } catch {
    return "unavailable";
  }
}
