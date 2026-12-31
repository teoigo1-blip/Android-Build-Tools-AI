import { NextResponse, type NextRequest } from "next/server";
import { contentSecurityPolicy } from "./lib/security";
import { GTM_ID } from "./lib/track";

/** Gives every page a CSP with its own nonce. Next.js reads it from the request and signs its scripts. */
export function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const policy = contentSecurityPolicy(nonce, { analytics: !!GTM_ID, dev: process.env.NODE_ENV === "development" });
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

// Pictures, models and scripts run nothing by themselves. "/" is apart because the pattern misses the base path alone.
export const config = { matcher: ["/", "/((?!_next/static|projects/).*)"] };
