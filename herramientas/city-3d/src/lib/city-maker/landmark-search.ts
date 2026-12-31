import type { Landmark } from "./landmarks";

/** Letters that are not a plain one with a mark. */
const LETTERS: Record<string, string> = { ı: "i", ø: "o", ł: "l", đ: "d", ð: "d", ß: "ss", æ: "ae", œ: "oe", þ: "th", ħ: "h" };
export const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[ıøłđðßæœþħ]/g, (c) => LETTERS[c]);

const SMALL = new Set(["the", "of", "in", "at", "and", "la", "el", "los", "las", "le", "les", "de", "del", "en", "y"]);
/** The words that count. The last one stays as it is, because it may be half written. */
export function wordsOf(text: string) {
  const words = plain(text).replace(/['’‘`´ʻʼ]/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return words.flatMap((w, i) => (i === words.length - 1 ? [w] : SMALL.has(w) ? [] : [w === "st" ? "saint" : w]));
}

/** The landmarks of the list by their English or Spanish name, those that begin like the query first. */
export function matchLandmarks(all: Landmark[], query: string): Landmark[] {
  const words = wordsOf(query), whole = words.join(" ");
  if (!words.length) return [];
  return all
    .flatMap((l) => {
      const names = [wordsOf(l.name), wordsOf(l.spanish)], own = names.flat(), known = [...own, ...wordsOf(l.city)];
      // A city alone means the city, not its landmarks.
      if (!words.some((w) => own.some((o) => o.startsWith(w)))) return [];
      if (!words.every((w) => known.some((k) => k.startsWith(w)))) return [];
      const titles = names.map((n) => n.join(" "));
      const rank = titles.includes(whole) ? 0 : titles.some((n) => n.startsWith(whole)) ? 2 : 4;
      return [{ l, rank: rank + (l.drawn ? 0 : 1) }];
    })
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 4)
    .map(({ l }) => l);
}
