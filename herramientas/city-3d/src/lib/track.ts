import { getConsentSnapshot } from "./consent";

const id = process.env.NEXT_PUBLIC_GTM_ID?.trim();
export const GTM_ID = id && /^GTM-[A-Z0-9]+$/.test(id) ? id : undefined;

export function trackCity(action: "build" | "picture" | "glb" | "share", city: string) {
  if (!GTM_ID || getConsentSnapshot() !== "granted") return;
  const w = window as Window & { dataLayer?: unknown[] };
  const layer = (w.dataLayer ??= []);
  // GTM expects gtag commands as an arguments object.
  function gtag(...command: [string, string, { city: string }]) {
    void command;
    // eslint-disable-next-line prefer-rest-params
    layer.push(arguments);
  }
  gtag("event", `city_${action}`, { city });
}
