"use client";

import { GoogleTagManager } from "@next/third-parties/google";
import { useEffect, useSyncExternalStore } from "react";
import { getConsentServerSnapshot, getConsentSnapshot, setConsent, subscribeConsent } from "@/lib/consent";
import { GTM_ID } from "@/lib/track";

function useConsent() {
  return useSyncExternalStore(subscribeConsent, getConsentSnapshot, getConsentServerSnapshot);
}

export function AnalyticsChoice() {
  const consent = useConsent();
  if (consent !== "granted" && consent !== "denied") return null;
  const enabled = consent === "granted";
  return (
    <button type="button" onClick={() => setConsent(enabled ? "denied" : "granted")}>
      {enabled ? "Disable analytics" : "Enable analytics"}
    </button>
  );
}

export function Analytics({ nonce }: { nonce?: string }) {
  const consent = useConsent();
  useEffect(() => {
    if (consent !== "granted") return;
    // A container already loaded in this tab survives a choice made in another tab.
    const changed = () => {
      if (getConsentSnapshot() !== "granted") location.reload();
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [consent]);

  if (!GTM_ID) return null;
  if (consent === "granted") return <GoogleTagManager gtmId={GTM_ID} nonce={nonce} />;
  if (consent !== null) return null;
  return (
    <section className="consent" role="dialog" aria-label="Analytics cookies" aria-describedby="consent-copy">
      <p id="consent-copy">
        Allow Google Analytics cookies to count visits, places viewed and exports?{" "}
        <a href="/cookies">Cookie policy</a>
      </p>
      <div>
        <button type="button" onClick={() => setConsent("denied")}>Reject</button>
        <button type="button" onClick={() => setConsent("granted")}>Accept</button>
      </div>
    </section>
  );
}
