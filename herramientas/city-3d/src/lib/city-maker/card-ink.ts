import { join } from "node:path";
import sharp from "sharp";
import type { DecodeTile } from "./elevation";
import { coordinates, type Area } from "./area";

// The fonts travel with the app, because servers have none. Only this backend reads them from files on a Mac.
process.env.PANGOCAIRO_BACKEND ??= "fontconfig";
// Every picture here is a new one: a cache would only take memory.
sharp.cache(false);
// Leave CPU time for other requests while rendering cards.
sharp.concurrency(1);

/** Preserve the Terrarium colour channels as data. */
export const tilePixels: DecodeTile = async (bytes, edge) => {
  const { data, info } = await sharp(bytes, { limitInputPixels: edge * edge })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== edge || info.height !== edge || info.channels !== 4) throw new Error("Invalid Terrarium tile");
  return data;
};

/**
 * A canvas for the server. It understands the calls that ground.ts makes, writes them down as SVG and
 * lets sharp paint them on another thread. SVG cannot erase: what would be erased gets the colour `erased`.
 */
export function svgCanvas(side: number, erased: string) {
  const shapes: string[] = [];
  let path = "", scale = 1, middle = 0, dash = "";
  const tenth = (v: number) => Math.round(v * 10) / 10;
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "round",
    globalCompositeOperation: "source-over",
    setTransform(a: number, _b: number, _c: number, _d: number, e: number) {
      scale = a;
      middle = e;
    },
    clearRect() {},
    fillRect(x: number, y: number, w: number, h: number) {
      shapes.push(`<path fill="${ctx.fillStyle}" d="M${x} ${y}h${w}v${h}h${-w}z"/>`);
    },
    beginPath() {
      path = "";
    },
    moveTo(x: number, y: number) {
      path += `M${tenth(x)} ${tenth(y)}`;
    },
    lineTo(x: number, y: number) {
      // As on a real canvas, a path may start with a line.
      path += `${path ? "L" : "M"}${tenth(x)} ${tenth(y)}`;
    },
    closePath() {
      path += "z";
    },
    fill(rule: CanvasFillRule = "nonzero") {
      const color = ctx.globalCompositeOperation === "destination-out" ? erased : ctx.fillStyle;
      shapes.push(`<path fill="${color}" fill-rule="${rule}" d="${path}"/>`);
    },
    setLineDash(lengths: number[]) {
      dash = lengths.length ? ` stroke-dasharray="${lengths}"` : "";
    },
    stroke() {
      shapes.push(
        `<path fill="none" stroke="${ctx.strokeStyle}" stroke-width="${ctx.lineWidth}" stroke-linecap="${ctx.lineCap}" stroke-linejoin="round"${dash} d="${path}"/>`,
      );
    },
  };
  return {
    canvas: { width: side, height: side, getContext: () => ctx } as unknown as HTMLCanvasElement,
    /** Red, green and blue of every pixel. */
    pixels() {
      const place = `translate(${middle} ${middle}) scale(${scale})`;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}"><g transform="${place}">${shapes.join("")}</g></svg>`;
      return sharp(Buffer.from(svg), { unlimited: true }).removeAlpha().raw().toBuffer();
    },
  };
}

function fontFor(text: string) {
  if (/\p{Script=Arabic}/u.test(text)) return { family: "Noto Sans Arabic", file: "NotoSansArabic-Bold.ttf" };
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return { family: "Noto Sans JP", file: "NotoSansJP-Bold.otf" };
  return { family: "Geist", file: "Geist-Bold.ttf" };
}
const ENTITY: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };

/** How much ink each pixel has, from 0 to 255, cut to the size of the text. */
export async function word(text: string, px: number) {
  const { family, file } = fontFor(text);
  const { data, info } = await sharp({
    text: {
      text: `<span foreground="white">${text.replace(/[&<>]/g, (c) => ENTITY[c])}</span>`,
      font: `${family} Bold ${px}`,
      fontfile: join(process.cwd(), "fonts", file),
      rgba: true,
      dpi: 72,
    },
  }).extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
export type Word = Awaited<ReturnType<typeof word>>;

/** The ink on the plinth: the name on the left and the coordinates on the right, as in the page. */
export async function lettering(area: Area, width: number, height: number) {
  const ink = new Uint8Array(width * height);
  const put = ({ data, width: w, height: h }: Word, left: number) => {
    const top = Math.round((height - h) / 2);
    for (let y = Math.max(0, -top); y < Math.min(h, height - top); y++) {
      for (let x = Math.max(0, -left); x < Math.min(w, width - left); x++) {
        ink[(top + y) * width + left + x] = data[y * w + x];
      }
    }
  };
  const margin = Math.round(height * 0.42);
  // The coordinates go first: they load the Latin font, which the other two fall back on.
  const where = await word(coordinates(area), height * (area.name ? 0.26 : 0.5));
  if (!area.name) {
    put(where, margin);
    return ink;
  }
  put(where, width - margin - where.width);
  const room = width - margin * 3 - where.width;
  let name = await word(area.name, height * 0.6);
  if (name.width > room) name = await word(area.name, (height * 0.6 * room) / name.width);
  put(name, margin);
  return ink;
}
