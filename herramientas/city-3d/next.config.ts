import { existsSync, readFileSync } from "node:fs";
import type { NextConfig } from "next";
import { CITY_PATH } from "./src/lib/city-path";
import { A_DAY } from "./src/lib/cache";
import { SECURITY_HEADERS } from "./src/lib/security";

// `bun run landmarks` writes it before every build, which copies it into the code. The server that runs that code does not need it.
const edition = "build/landmarks.edition";

const config: NextConfig = {
  env: { LANDMARKS_EDITION: existsSync(edition) ? readFileSync(edition, "utf8") : "" },
  devIndicators: false,
  poweredByHeader: false,
  basePath: CITY_PATH,
  // No page uses next/image. This closes /_next/image, which would decode pictures for anyone.
  images: { unoptimized: true },
  // `next dev` would write an AGENTS.md telling coding agents to follow whatever its command line prints.
  agentRules: false,
  experimental: { agentUpgrade: false },
  headers: async () => [
    { source: "/:path*", headers: SECURITY_HEADERS },
    // By default browsers ask again for each file whenever a city comes back. These change once in a long while.
    ...["landmarks", "tiles"].map((folder) => ({ source: `/projects/${folder}/:file`, headers: [{ key: "Cache-Control", value: A_DAY }] })),
  ],
};

export default config;
