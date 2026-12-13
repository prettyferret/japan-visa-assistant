export const modelOptions = [
  {
    id: "Qwen2.5-3B-Instruct-q4f16_1-MLC",
    label: "Qwen 2.5 · 3B",
    download: "около 1,7 GB",
    note: "Рекомендуется для понимания сообщений. Нужно больше памяти (~2,5 GB GPU по конфигурации WebLLM).",
  },
  {
    id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC",
    label: "Qwen 2.5 · 1.5B",
    download: "около 830 MB",
    note: "Облегчённая экспериментальная версия: в проверках ошибалась с именами и намерением. Все данные нужно сверять.",
  },
] as const;
export type ModelId = (typeof modelOptions)[number]["id"];
export const DEFAULT_MODEL: ModelId = modelOptions[0].id;
export function isModelId(value: string): value is ModelId {
  return modelOptions.some((option) => option.id === value);
}
export function modelInfo(id: string) {
  return modelOptions.find((option) => option.id === id) ?? {
    id, label: id, download: "размер не указан", note: "Модель выбрана администратором из каталога WebLLM.",
  };
}
