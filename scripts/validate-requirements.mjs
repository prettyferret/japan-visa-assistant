import fs from 'node:fs';
import path from 'node:path';
import { requirementsSchema } from './requirements-schema.mjs';

const root = path.resolve(import.meta.dirname, '..');
const input = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'src/requirements/catalogue.json');
const config = JSON.parse(fs.readFileSync(path.join(root, 'maintenance/requirements-refresh.json'), 'utf8'));
const data = requirementsSchema.parse(JSON.parse(fs.readFileSync(input, 'utf8')));
const now = new Date().toISOString().slice(0,10);
const hosts = new Set(config.sources.allowedHosts);
const check = (ok, reason) => { if (!ok) throw Error(reason); };
check(data.checkedAt <= now, 'Catalogue checkedAt is in the future');
for (const [id, source] of Object.entries(data.sources)) {
  check(hosts.has(new URL(source.url).hostname), `Source host not approved: ${id}`);
  check(source.checkedAt <= now && source.checkedAt <= data.checkedAt, `Invalid checkedAt: ${id}`);
  check(!source.publishedAt || source.publishedAt <= source.checkedAt, `Future publication date: ${id}`);
}
const routeIds = new Set(), selections = new Set(), ids = new Set();
for (const route of data.routes) {
  check(route.id.startsWith(`${route.country}-`), `Route id must have country prefix: ${route.id}`);
  check(!routeIds.has(route.id), `Duplicate route: ${route.id}`); routeIds.add(route.id);
  const selection = `${route.country}:${route.city.toLocaleLowerCase('ru')}:${route.profile || 'general'}`;
  check(!selections.has(selection), `Ambiguous city route: ${selection}`); selections.add(selection);
  check(route.city !== '*' || route.coverage === 'partial', `Wildcard must be partial: ${route.id}`);
  check(route.coverage !== 'partial' || route.gaps.length > 0, `Partial route needs gaps: ${route.id}`);
  for (const sourceId of route.sourceIds) check(Boolean(data.sources[sourceId]), `Unknown routing source: ${sourceId}`);
  check(route.sourceIds.includes(route.entrySourceId), `Entry source must belong to route: ${route.id}`);
  const keys = new Set();
  for (const item of route.items) {
    check(!keys.has(item.key), `Duplicate item key: ${route.id}/${item.key}`); keys.add(item.key);
    const mark = `req.${route.id}.${item.key}.v${item.revision}`;
    check(!ids.has(mark), `Duplicate mark id: ${mark}`); ids.add(mark);
    for (const proof of item.evidence) check(Boolean(data.sources[proof.sourceId]), `Unknown evidence source: ${proof.sourceId}`);
  }
  const references = [...route.sourceIds, ...route.items.flatMap((item) => item.evidence.map((proof) => proof.sourceId))];
  check(route.coverage === 'partial' || references.every((id) => data.sources[id].access === 'direct'), `Indexed evidence requires partial coverage: ${route.id}`);
}
const retired = new Set();
for (const [country, marks] of Object.entries(data.retiredMarkIds)) {
  for (const mark of marks) {
    check(mark.startsWith(`req.${country}-`), `Retired mark has wrong country: ${mark}`);
    check(!ids.has(mark) && !retired.has(mark), `Retired mark duplicate/active: ${mark}`);
    retired.add(mark);
  }
}
// On a proposal, compare against the approved catalogue so changed obligations cannot retain old checkmarks.
const approvedPath = path.join(root, 'src/requirements/catalogue.json');
if (input !== approvedPath) {
  const approved = requirementsSchema.parse(JSON.parse(fs.readFileSync(approvedPath, 'utf8')));
  check(data.revision !== approved.revision, 'Proposal must change catalogue revision');
  for (const oldRoute of approved.routes) {
    for (const oldItem of oldRoute.items) {
      const mark = `req.${oldRoute.id}.${oldItem.key}.v${oldItem.revision}`;
      check(ids.has(mark) || data.retiredMarkIds[oldRoute.country].includes(mark), `Removed/changed mark must be retained as retired: ${mark}`);
    }
  }
  for (const country of ['fr','it','jp'])
    for (const mark of approved.retiredMarkIds[country])
      check(data.retiredMarkIds[country].includes(mark), `Existing retired mark must remain readable: ${mark}`);
  for (const route of data.routes) {
    const previous = approved.routes.find((entry) => entry.id === route.id);
    if (!previous) continue;
    const scopeChanged = route.country !== previous.country || route.city !== previous.city || route.eligibility !== previous.eligibility || route.profile !== previous.profile;
    for (const item of route.items) {
      const old = previous.items.find((entry) => entry.key === item.key);
      if (!old) continue;
      const obligationChanged = ['title','description','condition'].some((key) => old[key] !== item[key]);
      check(item.revision >= old.revision, `Revision rollback: ${route.id}/${item.key}`);
      check(!(scopeChanged || obligationChanged) || item.revision > old.revision, `Changed item needs a new checkmark revision: ${route.id}/${item.key}`);
    }
  }
}
console.log(JSON.stringify({valid:true, revision:data.revision, routes:data.routes.length, items:ids.size,
  partial:data.routes.filter((entry)=>entry.coverage==='partial').map((entry)=>entry.id)},null,2));
