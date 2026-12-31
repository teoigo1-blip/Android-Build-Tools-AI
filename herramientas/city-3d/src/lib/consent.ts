/** localStorage key holding the visitor's analytics choice. Not a cookie. */
export const CONSENT_KEY = "cookie-consent";
const CONSENT_EVENT = "cookie-consent-change";

export type Consent = "granted" | "denied";
/** `pending` only exists on the server, before the browser can be read. */
export type ConsentState = Consent | "pending" | null;

// Keep the choice for this page when the browser blocks storage.
let unsaved: Consent | undefined;

export function getConsentSnapshot(): ConsentState {
  if (unsaved) return unsaved;
  try {
    const value = window.localStorage.getItem(CONSENT_KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

function store(next: Consent) {
  try {
    window.localStorage.setItem(CONSENT_KEY, next);
    unsaved = undefined;
  } catch {
    unsaved = next;
    // A full store may still allow us to remove a previous grant.
    try {
      window.localStorage.removeItem(CONSENT_KEY);
    } catch {}
  }
}

export function getConsentServerSnapshot(): ConsentState {
  return "pending";
}

export function subscribeConsent(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(CONSENT_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(CONSENT_EVENT, onStoreChange);
  };
}

/** Removes Google Analytics cookies (_ga, _ga_<id>) on every parent domain they may live on. */
function clearAnalyticsCookies() {
  const names = document.cookie
    .split(";")
    .map((c) => c.split("=")[0].trim())
    .filter((name) => name === "_ga" || name.startsWith("_ga_") || name === "_gid");
  if (!names.length) return;
  const parts = location.hostname.split(".");
  const domains = [""];
  for (let i = 0; i < parts.length - 1; i++) domains.push(`; domain=.${parts.slice(i).join(".")}`);
  for (const name of names) {
    for (const domain of domains) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
    }
  }
}

export function setConsent(next: Consent) {
  const wasGranted = getConsentSnapshot() === "granted";
  store(next);
  window.dispatchEvent(new Event(CONSENT_EVENT));
  if (next === "denied") {
    clearAnalyticsCookies();
    // GTM can't be unloaded once it ran: reload so the page continues without it.
    if (wasGranted) location.reload();
  }
}
