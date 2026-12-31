import { createHash } from "node:crypto";
import { A_DAY } from "@/lib/cache";
import { landmarkCatalogue } from "@/lib/city-maker/landmark-files";

/** A model of data/extracts. Those in public/projects/landmarks are served as they are. It stays compressed: the page opens it, see source.ts. */
export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const id = (await params).file.match(/^([a-z0-9-]+)\.bin$/)?.[1];
  const data = id && (await landmarkCatalogue()).model(id);
  if (!data) return new Response(null, { status: 404 });
  const etag = `"${createHash("sha256").update(data).digest("base64url").slice(0, 22)}"`;
  const headers = { "Cache-Control": A_DAY, ETag: etag };
  // The day after, a visitor that has it only needs to know that it is still good.
  if (request.headers.get("if-none-match")?.includes(etag)) return new Response(null, { status: 304, headers });
  return new Response(new Uint8Array(data), { headers: { ...headers, "Content-Type": "application/octet-stream" } });
}
