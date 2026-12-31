import { areaQuery, NOWHERE, type Area } from "@/lib/city-maker/area";
import { cardPath } from "@/lib/city-maker/card-url";

export const linkTo = (area: Area) => `${location.origin}${location.pathname}?${areaQuery(area)}`;

export function postText({ name, look }: Area) {
  if (look === "snow") return `${name === NOWHERE ? "It's snowing here" : `${name}, in the snow`}. Make yours:`;
  return `${name === NOWHERE ? "A place I like" : name}, as a 3D postcard. Make yours:`;
}

export const composerUrl = (area: Area) =>
  `https://x.com/intent/post?${new URLSearchParams({ text: postText(area), url: linkTo(area), via: "danimarindev" })}`;

export const fileName = ({ name }: Area) =>
  name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "city";

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Puts the post picture on the clipboard, so it can be pasted into X. */
export async function copyPicture(blob: Blob) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ [blob.type || "image/png"]: blob })]);
    return true;
  } catch {
    return false;
  }
}

export function openPost(area: Area) {
  const post = window.open(composerUrl(area), "_blank");
  if (post) post.opener = null;
  return !!post;
}

export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // In-app browsers often have no clipboard, or keep it from the page.
    const field = document.createElement("textarea");
    field.value = text;
    field.readOnly = true;
    field.style.cssText = "position:fixed;top:0;opacity:0;font-size:16px";
    document.body.append(field);
    field.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      field.remove();
    }
  }
}

/** A finger rather than a mouse: here a download may go nowhere, without any error. */
export const onPhone = () => matchMedia("(pointer: coarse)").matches;
let sheet: boolean | undefined;
/** Whether the system's share sheet takes pictures. In-app browsers often have none. */
export const hasShareSheet = () =>
  (sheet ??= !!navigator.canShare?.({ files: [new File([""], "city.png", { type: "image/png" })] }));

const warmed = new Set<string>();
/**
 * Has the card drawn before X asks for it, since X does not wait long. Only when somebody is about
 * to share: most visitors never do, and in a peak their cards would push out the ones that count.
 */
export function warmCard(area: Area) {
  const path = cardPath(area);
  if (warmed.has(path)) return;
  if (warmed.size >= 64) warmed.delete(warmed.values().next().value!);
  warmed.add(path);
  fetch(path)
    // A redirect is the fallback picture: the server was too busy.
    .then((res) => (!res.ok || res.redirected) && warmed.delete(path))
    .catch(() => warmed.delete(path));
}
