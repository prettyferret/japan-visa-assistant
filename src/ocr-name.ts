import type { FieldId, Proposal } from "./types";

type NameField = "surname" | "givenNames";
const nameLabels: Record<NameField, RegExp> = {
  surname: /\b(?:surname|last name)\b|фамили[яи]/iu,
  givenNames: /\b(?:given names?|first names?)\b|(?:^|\s)имя(?:\s|\/|:|$)/iu,
};
const otherLabel = /nationality|citizenship|date of|birth|expiry|expiration|passport|authority|signature|place of|sex\b|гражданств|рожден|выдач|действ|подпись|место|орган/iu;
const latinName = /^[A-Za-z]+(?:[ '\-][A-Za-z]+)*$/;
const normalized = (value: string) => value.trim().replace(/\s+/g, " ").toUpperCase();
const related = (source: string, proposed: string) => {
  const a = normalized(source);
  // A mixed-script model response is not the value. Its verified Latin words
  // can only anchor us to the FULL original Latin line of the labelled block.
  const b = normalized(proposed).split(" ").filter((word) => /^[A-Z]+(?:['\-][A-Z]+)*$/.test(word)).join(" ");
  return Boolean(b) && (a === b || ` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `));
};
interface Line { raw: string; start: number; end: number }

/** Recover a literal Latin name only inside a clearly labelled OCR block.
 * No transliteration, no guessed patronymic, no generic first-word truncation.
 */
export function groundedOcrName(field: FieldId, proposed: string, text: string): Proposal | null {
  if (field !== "surname" && field !== "givenNames") return null;
  const lines: Line[] = [...text.matchAll(/[^\r\n]+/g)].flatMap((match) => {
    const raw = match[0].trim();
    const start = match.index + match[0].indexOf(raw);
    return raw ? [{ raw, start, end: start + raw.length }] : [];
  });
  const candidates: Array<{ value: string; evidence: string }> = [];
  for (let i = 0; i < lines.length; i++) {
    const header = lines[i];
    if (!nameLabels[field].test(header.raw)) continue;
    const values: string[] = [], evidence: Line[] = [];
    const sameLine = header.raw.split(/[:/]/).slice(1).join(" ").trim();
    const inline = latinName.test(sameLine)
      && !nameLabels.surname.test(sameLine) && !nameLabels.givenNames.test(sameLine)
      ? [{ raw: sameLine, start: header.start + header.raw.indexOf(sameLine), end: header.end }] : [];
    const block = [...inline, ...lines.slice(i + 1, i + 7)];
    for (const line of block) {
      const raw = line.raw;
      if (nameLabels.surname.test(raw) || nameLabels.givenNames.test(raw) || otherLabel.test(raw)) break;
      let value = raw.replace(/\s*\/\s*$/, "").trim().replace(/\s+/g, " ");
      if (/[0-9<>]/.test(value)) break;
      if (/\p{Script=Cyrillic}/u.test(value)) {
        const latinParts = raw.split("/").map((part) => part.trim().replace(/\s+/g, " ")).filter((part) => latinName.test(part));
        if (latinParts.length !== 1) {
          if (values.length) break;
          continue;
        }
        value = latinParts[0]; // Literal bilingual value after '/', never a transliteration.
      }
      if (!latinName.test(value)) break;
      if (!values.length) {
        values.push(value); evidence.push(line);
      } else {
        // Keep a wrapped second Latin name if the model's sequence includes it;
        // never append an OCR-corrupted next field label as a name.
        const joined = [...values, value].join(" ");
        if (!related(joined, proposed) || !normalized(proposed).startsWith(normalized(joined))) break;
        values.push(value); evidence.push(line);
      }
    }
    if (values.length) candidates.push({
      value: values.join(" "),
      evidence: text.slice(evidence[0].start, evidence[evidence.length - 1].end),
    });
  }
  if (!candidates.length || new Set(candidates.map((item) => normalized(item.value))).size !== 1 || !related(candidates[0].value, proposed)) return null;
  return { field, ...candidates[0], source: "OCR → локальная модель" };
}
