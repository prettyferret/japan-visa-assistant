import raw from "./catalogue.json";
import type { CountryId } from "../types";

export interface RequirementSource {
  url: string;
  title: string;
  checkedAt: string;
  access: "direct" | "indexed";
  publishedAt: string | null;
}
export interface Requirement {
  key: string;
  revision: number;
  title: string;
  description: string;
  condition: string;
  evidence: { sourceId: string; quote: string }[];
}
export interface RequirementRoute {
  id: string;
  country: CountryId;
  city: string;
  profile?: "general" | "student";
  label: string;
  eligibility: string;
  sourceIds: string[];
  entrySourceId: string;
  coverage: "reviewed-list" | "partial";
  gaps: string[];
  items: Requirement[];
}
interface Catalogue {
  schemaVersion: number;
  revision: string;
  checkedAt: string;
  maxAgeDays: number;
  scope: string;
  retiredMarkIds: Record<CountryId, string[]>;
  sources: Record<string, RequirementSource>;
  routes: RequirementRoute[];
}
export interface ChecklistItem {
  id: string;
  key?: string;
  title: string;
  description: string;
  condition?: string;
  sources?: RequirementSource[];
}
export const requirementsCatalogue = raw as Catalogue;
export const requirementId = (route: RequirementRoute, item: Requirement) =>
  `req.${route.id}.${item.key}.v${item.revision}`;

// Exact route names only: no geocoding, district inference, or substring matching.
export function routeCity(value: string): string {
  return value.trim().toLocaleLowerCase("ru").replace(/^г\.\s*/, "").replace(/\s+/g, " ");
}
export function getRequirements(country: CountryId, city: string, date = new Date().toISOString().slice(0, 10), profile: "general" | "student" = "general", occupation = "") {
  const routes = requirementsCatalogue.routes.filter((route) => route.country === country && (route.profile || "general") === profile);
  const route = routes.find((entry) => routeCity(entry.city) === routeCity(city)) ||
    routes.find((entry) => entry.city === "*") || null;
  const sourceIds = route ? [...route.sourceIds, ...route.items.flatMap((item) => item.evidence.map((proof) => proof.sourceId))] : [];
  const checkedDates = [requirementsCatalogue.checkedAt, ...sourceIds.map((id) => requirementsCatalogue.sources[id].checkedAt)];
  const oldestCheck = checkedDates.reduce((oldest, value) => value < oldest ? value : oldest);
  const stale = checkedDates.some((checked) => Date.parse(date) - Date.parse(checked) > requirementsCatalogue.maxAgeDays * 86400000);
  const items: ChecklistItem[] = route?.items.filter((item) =>
    (item.key !== "study" || profile === "student" || occupation === "STUDENT" || !occupation) &&
    (item.key !== "pension" || occupation === "RETIRED" || !occupation) &&
    (item.key !== "employment" || !occupation || ["EMPLOYED", "SELF-EMPLOYED", "OTHER"].includes(occupation))
  ).map((item) => ({
    id: requirementId(route, item), key: item.key, title: item.title, description: item.description,
    condition: item.condition,
    sources: [...new Set(item.evidence.map((proof) => proof.sourceId))]
      .map((id) => requirementsCatalogue.sources[id]),
  })) || [];
  return { route, items, stale, checkedAt: oldestCheck, supportedCities: routes.filter((entry) => entry.city !== "*").map((entry) => entry.city) };
}
export function allowedRequirementIds(country: CountryId): Set<string> {
  // Legacy v1-v3 marks remain readable, but never match the new, route/version-scoped items.
  const ids = new Set(["passport", "application", "photo", "stay", "finance", country === "jp" ? "itinerary" : "insurance"]);
  for (const id of requirementsCatalogue.retiredMarkIds[country]) ids.add(id);
  for (const route of requirementsCatalogue.routes.filter((entry) => entry.country === country))
    for (const item of route.items) ids.add(requirementId(route, item));
  return ids;
}
