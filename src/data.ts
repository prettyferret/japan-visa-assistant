import { countryIds } from "./types";
import type { CountryId } from "./types";
import { getRequirements } from "./requirements";
export type { ChecklistItem } from "./requirements";
interface CountryMeta {
  name: string;
  region: string;
  url: string;
  source: string;
  note: string;
}
export function isCountryId(value: string): value is CountryId {
  return (countryIds as readonly string[]).includes(value);
}
export function countryName(value: string): string {
  return isCountryId(value) ? countries[value].name : value || "Не заполнено";
}
export const countries: Record<CountryId, CountryMeta> = {
  fr: {
    name: "Франция", region: "Европа · Шенген",
    url: "https://ru.diplomatie.gouv.fr/ru/demander-un-visa",
    source: "Посольство Франции в России",
    note: "Электронное заявление оформляется через France-Visas; приложение не отправляет его.",
  },
  it: {
    name: "Италия", region: "Европа · Шенген",
    url: "https://consmosca.esteri.it/ru/servizi-consolari-e-visti/servizi-per-il-cittadino-straniero/visti/dove-chiedere-un-visto/",
    source: "Консульство Италии: порядок подачи",
    note: "Оператор зависит от места проживания: VMS для Москвы/области, Almaviva для остальной части московского округа. У Санкт-Петербурга свой округ.",
  },
  jp: {
    name: "Япония", region: "Азия · Туристическая поездка",
    url: "https://www.ru.emb-japan.go.jp/itpr_ru/visainfo.html",
    source: "Посольство Японии: порядок подачи",
    note: "Документы принимаются через JVAC; требования Москвы и Санкт-Петербурга различаются.",
  },
};
export const checklist = (country: CountryId, submissionCity = "") =>
  getRequirements(country, submissionCity).items;
export const disclaimer =
  "Перечень составлен по официальным источникам для указанного контекста. Условные пункты относятся только к описанной ситуации; консульство вправе запросить дополнения.";
