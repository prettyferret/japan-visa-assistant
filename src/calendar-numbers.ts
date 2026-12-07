/** Source grounding for Russian calendar days, not a parser of travel intent. */
const ordinalStems = [
  "перв", "втор", "трет", "четверт", "пят", "шест", "седьм", "восьм", "девят", "десят",
  "одиннадцат", "двенадцат", "тринадцат", "четырнадцат", "пятнадцат", "шестнадцат",
  "семнадцат", "восемнадцат", "девятнадцат", "двадцат",
];
function ordinal(word: string): number | undefined {
  if (/^трет(?:ий|ье|ьего|ьем|ьему|ьим)$/.test(word)) return 3;
  const match = word.match(/^(.*?)(?:ый|ий|ой|ое|ее|ого|его|ом|ому|ым)$/);
  if (!match) return undefined;
  if (match[1] === "тридцат") return 30;
  const index = ordinalStems.indexOf(match[1]);
  return index >= 0 && index !== 2 ? index + 1 : undefined;
}
export function calendarDayValues(text: string): number[] {
  const tokens = text.toLowerCase().replaceAll("ё", "е").match(/\d+|\p{L}+/gu) || [];
  const values: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === "двадцать" || token === "тридцать") {
      const unit = ordinal(tokens[i + 1] || "");
      if (unit !== undefined) {
        const value = (token === "двадцать" ? 20 : 30) + unit;
        if (unit <= 9 && value <= 31) values.push(value);
        i++; // Do not accept the unit alone from an invalid compound day.
      }
      continue;
    }
    if (/^\d+$/.test(token)) {
      // A stated duration is not evidence of the day of the month.
      if (/^(?:день|дня|дней|недел\p{L}*|days?|weeks?)$/u.test(tokens[i + 1] || "")) continue;
      const number = Number(token);
      if (number >= 1 && number <= 31) values.push(number);
    } else {
      const number = ordinal(token);
      if (number !== undefined) values.push(number);
    }
  }
  return values;
}
