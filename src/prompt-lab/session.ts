import { checkRawResponse, requestProblem } from "./logic";
import type { LabRequest, LabResult } from "./logic";
import type { ModelId } from "../models";
import type { LabTransport, TransportFactory } from "./transport";

export interface LabState {
  phase: "off" | "loading" | "ready" | "running" | "error";
  modelId: ModelId | null;
  progress: string;
  percent: number | null;
  error: string;
  result: LabResult | null;
}
export const initialLabState = (): LabState => ({
  phase: "off", modelId: null, progress: "Модель не загружена.", percent: null, error: "", result: null,
});
function bounded<T>(task: Promise<T>, signal: AbortSignal, milliseconds: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: () => void = () => {};
  const interruption = new Promise<never>((_, reject) => {
    abort = () => reject(new Error("Операция отменена."));
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    timer = setTimeout(() => reject(new Error(message)), milliseconds);
  });
  // Both promises are observed even when a cancelled worker never settles or rejects later.
  return Promise.race([task, interruption]).finally(() => {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  });
}
export class LabSession {
  state = initialLabState();
  private client: LabTransport | null = null;
  private abort: AbortController | null = null;
  private epoch = 0;
  constructor(
    private factory: TransportFactory,
    private changed: (state: LabState) => void,
    private deadlines = { load: 600000, run: 45000 },
  ) {}
  private emit(patch: Partial<LabState>) {
    this.state = { ...this.state, ...patch };
    this.changed(this.state);
  }
  private release() {
    this.abort?.abort(); this.abort = null;
    this.client?.dispose(); this.client = null;
  }
  async load(modelId: ModelId): Promise<boolean> {
    if (this.state.phase === "loading" || this.state.phase === "running") return false;
    const epoch = ++this.epoch;
    this.release();
    const abort = new AbortController(); this.abort = abort;
    this.emit({ phase: "loading", modelId, progress: "Запускаем WebGPU и модель…", percent: null, error: "" });
    try {
      const client = this.factory(modelId); this.client = client;
      await bounded(client.load((progress) => {
        if (this.epoch !== epoch || this.client !== client || this.state.phase !== "loading") return;
        this.emit({ progress: progress.text, percent: typeof progress.progress === "number" && Number.isFinite(progress.progress)
          ? Math.round(Math.max(0, Math.min(1, progress.progress)) * 100) : null });
      }), abort.signal, this.deadlines.load, "Загрузка/инициализация не завершилась за 10 минут. Worker остановлен; ввод сохранён.");
      if (this.epoch !== epoch) return false;
      this.emit({ phase: "ready", progress: "Модель готова. Один прогон — один запрос фамилии и имени.", percent: null });
      return true;
    } catch (error) {
      if (this.epoch !== epoch) return false;
      this.release();
      this.emit({ phase: "error", progress: "Модель остановлена после ошибки. Ввод сохранён.", error: error instanceof Error ? error.message : "Не удалось запустить модель.", percent: null });
      return false;
    } finally {
      if (this.epoch === epoch) this.abort = null;
    }
  }
  async run(input: LabRequest): Promise<boolean> {
    if (this.state.phase !== "ready" || !this.client) return false;
    const problem = requestProblem(input) || (input.modelId !== this.state.modelId ? "Выбранная модель не совпадает с загруженной." : "");
    if (problem) { this.emit({ error: problem }); return false; }
    const request = { ...input };
    const epoch = ++this.epoch, client = this.client;
    const abort = new AbortController(); this.abort = abort;
    this.emit({ phase: "running", error: "", result: null, progress: "Получаем сырой ответ модели…", percent: null });
    const start = performance.now();
    try {
      const response = await bounded(client.run(request), abort.signal, this.deadlines.run,
        "Модель не ответила за 45 секунд. Worker остановлен; промпт и текст сохранены. Запустите модель заново.");
      if (this.epoch !== epoch) return false;
      this.emit({ progress: "Проверяем ответ тем же кодом, что в приложении…" });
      const guard = await checkRawResponse(request, response);
      if (this.epoch !== epoch) return false;
      this.emit({ phase: "ready", progress: "Прогон завершён. Сырой ответ и проверка показаны отдельно.",
        result: { request, response, guard, elapsedMs: performance.now() - start } });
      return true;
    } catch (error) {
      if (this.epoch !== epoch) return false;
      this.release();
      this.emit({ phase: "error", progress: "Модель остановлена после ошибки. Ввод сохранён.", error: error instanceof Error ? error.message : "Не удалось выполнить запрос.", percent: null });
      return false;
    } finally {
      if (this.epoch === epoch) this.abort = null;
    }
  }
  close() {
    ++this.epoch;
    this.release();
    this.emit({ phase: "off", modelId: null, percent: null, error: "", progress: "Worker остановлен. Для нового прогона запустите модель заново." });
  }
  clearResult() {
    if (this.state.phase === "loading" || this.state.phase === "running") return;
    this.emit({ result: null, error: "" });
  }
}
