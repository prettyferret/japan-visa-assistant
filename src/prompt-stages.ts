export const promptStages = {
  intent: "Намерение пользователя",
  extract: "Поля анкеты",
  passportNames: "Имя и фамилия из OCR",
  tripDates: "Даты поездки",
  tripDuration: "Длительность поездки",
  cityExtraction: "Город подачи",
  cityValidation: "Проверка названия города",
} as const;
export type PromptStage = keyof typeof promptStages;
export const promptStageIds = Object.keys(promptStages) as PromptStage[];
