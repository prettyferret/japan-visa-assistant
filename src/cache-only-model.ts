const scopes = ["webllm/config", "webllm/model", "webllm/wasm"];
const missing = () => new Error("Ресурс модели отсутствует в кэше. Скачивание требует явного согласия.");

/** Only in the dedicated cache-only LLM worker, never in the window realm. */
export function installCacheOnlyModelAccess(): void {
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    if (request.method !== "GET") throw missing();
    for (const cacheName of scopes) {
      const response = await caches.match(request, { cacheName });
      if (response?.ok) return response;
    }
    throw missing();
  };
  // Cache.add/addAll use browser-internal network fetch, not globalThis.fetch.
  // Guard them too, including an eviction race after the main-thread preflight.
  Cache.prototype.add = async function (this: Cache, request) {
    if (!(await this.match(request))?.ok) throw missing();
  };
  Cache.prototype.addAll = async function (this: Cache, requests) {
    for (const request of requests) {
      if (!(await this.match(request))?.ok) throw missing();
    }
  };
}
