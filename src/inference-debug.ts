const KEY = "visa.debug.inference";
let warned = false;
/** Explicit opt-in, dev-only. Nothing but the flag is persisted; no server or tracing calls. */
export function inferenceDebugEnabled(): boolean {
  if (!import.meta.env.DEV) return false;
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
export function debugInference(stage: string, payload: unknown): void {
  if (!inferenceDebugEnabled()) return;
  if (!warned) {
    console.warn(
      '[visa inference] Debug включён: запросы и ответы могут содержать личные сведения. Используйте только синтетику, не пересылайте логи. Отключить: localStorage.removeItem("visa.debug.inference").',
    );
    warned = true;
  }
  console.groupCollapsed(`[visa inference] ${stage}`);
  console.log(payload);
  console.groupEnd();
}
