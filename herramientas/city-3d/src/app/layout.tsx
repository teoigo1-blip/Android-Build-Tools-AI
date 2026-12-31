import type { Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { headers } from "next/headers";
import { Analytics } from "@/components/analytics";
import { GTM_ID } from "@/lib/track";
import "./consent.css";
import "./projects.css";

export const viewport: Viewport = { viewportFit: "cover" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  // Also keeps every page dynamic: a prerendered one would have no nonce, and its scripts would not run.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en">
      <body className={GeistSans.className}>{children}{GTM_ID && <Analytics nonce={nonce} />}</body>
    </html>
  );
}
