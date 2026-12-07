import { z } from 'zod';
const day = z.iso.date();
const id = z.string().regex(/^[a-z][a-z0-9-]*$/);
const source = z.object({
  url: z.url().startsWith('https://'), title: z.string().min(5), checkedAt: day,
  access: z.enum(['direct', 'indexed']), publishedAt: day.nullable(),
}).strict();
const requirement = z.object({
  key: id, revision: z.number().int().positive(), title: z.string().min(5), description: z.string().min(15),
  condition: z.string(), evidence: z.array(z.object({ sourceId: id, quote: z.string().min(8) }).strict()).min(1),
}).strict();
const route = z.object({
  id, country: z.enum(['fr','it','jp']), city: z.string().min(1), profile: z.enum(['general', 'student']).optional(), label: z.string().min(5),
  eligibility: z.string().min(15), sourceIds: z.array(id).min(1), entrySourceId: id,
  coverage: z.enum(['reviewed-list','partial']), gaps: z.array(z.string().min(10)),
  items: z.array(requirement).min(1),
}).strict();
export const requirementsSchema = z.object({
  schemaVersion: z.literal(1), revision: z.string().regex(/^\d{4}-\d{2}-\d{2}\.\d+$/),
  checkedAt: day, maxAgeDays: z.number().int().min(1).max(90), scope: z.string().min(20),
  retiredMarkIds: z.object(Object.fromEntries(['fr','it','jp'].map((country) => [country, z.array(z.string().regex(/^req\.[a-z0-9-]+\.[a-z0-9-]+\.v[1-9][0-9]*$/))]))).strict(),
  sources: z.record(id, source), routes: z.array(route).min(1),
}).strict();
export const requirementsJSONSchema = z.toJSONSchema(requirementsSchema);
