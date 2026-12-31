import { CITY_RESOURCES } from "@/lib/city-path";
import { LOOKS, onMap, SIZES, type Area } from "./area";

/** Raise it when the drawing changes, or to drop wrong pictures: X and Cloudflare keep the old pictures by their address. */
const VERSION = 5;

/** The letters that the files in fonts/ can write. */
const LATIN = "A-Za-zÀ-ÖØ-öø-ēĖ-īĮ-ķĹ-ľŁ-ňŊ-ōŐ-žƠơƯưȘ-țəẀ-ẅẠ-ỹ";
const CYRILLIC = "Ѐ-џҐ-ғҖҗҚқҢңҮ-ҳҶҷҺһӘәӨөӢӣӮӯ";
const EASTERN = "\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}ー\\p{Script=Arabic}\u064b-\u0652";
const WRITABLE = new RegExp(`^[${LATIN}${CYRILLIC}${EASTERN}\\d '’.,!·()&-]$`, "u");

/** The Japanese font has the characters of Shift JIS. Some Chinese ones are not among them. */
let kanji: Set<string> | undefined;
function inShiftJis(character: string) {
  if (!kanji) {
    const bytes: number[] = [];
    for (let lead = 0x88; lead <= 0xea; lead++) {
      if (lead >= 0xa0 && lead <= 0xdf) continue;
      for (let trail = 0x40; trail <= 0xfc; trail++) if (trail !== 0x7f) bytes.push(lead, trail);
    }
    kanji = new Set(new TextDecoder("shift_jis").decode(new Uint8Array(bytes)));
  }
  return kanji.has(character);
}
const writable = (c: string) => WRITABLE.test(c) && (!/\p{Script=Han}/u.test(c) || inShiftJis(c));

/** The name as the card writes it, or nothing: then the coordinates take its place. */
export function cardName(raw: string) {
  const letters = raw
    .normalize("NFC")
    .replace(/[\p{C}\s]+/gu, " ")
    .replace(/[`‘ʻʼʾʿ]/g, "’")
    .replace(/[/‐-―]/g, "-")
    .trim();
  // A letter without its accent beats no name: Ḩamāh becomes Hamāh.
  const name = [...letters].map((c) => (writable(c) ? c : [...c.normalize("NFD")][0]));
  // The picture comes from this domain, so it does not advertise others.
  if (!name.every(writable) || /\p{M}{3}|\.\p{L}{2}/u.test(name.join(""))) return "";
  return name.slice(0, 40).join("").trim();
}

/** Match shared coordinates. Rounding further can push a landmark outside the square. */
const degrees = (v: number) => (Number(v.toFixed(5)) || 0).toFixed(5);
const cardFile = ({ name, lat, lon, size, look }: Area) =>
  `${[VERSION, degrees(lat), degrees(lon), size, look, cardName(name)].join("_")}.jpg`;

/** Address of the picture that social networks show for an area. */
export function cardPath(area: Area) {
  return `${CITY_RESOURCES}/card/${encodeURIComponent(cardFile(area))}`;
}

/** Only what cardPath writes is an address: one picture, one entry in every cache. */
export function parseCard(file: string): Area | undefined {
  const [, lat, lon, side, style, ...rest] = file.replace(/\.jpg$/, "").split("_");
  const size = SIZES.find((s) => `${s}` === side), look = LOOKS.find((l) => l === style);
  if (!size || !look || rest.length !== 1) return;
  const area: Area = { name: rest[0], lat: Number(lat), lon: Number(lon), size, look };
  if (!onMap(area.lat, area.lon)) return;
  return cardFile(area) === file ? area : undefined;
}
