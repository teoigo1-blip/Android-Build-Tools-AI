import { A_DAY } from "@/lib/cache";
import { landmarkCatalogue } from "@/lib/city-maker/landmark-files";

/** The landmarks that have to do with what is being typed. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q") ?? "";
  if (query.length > 200) return new Response(null, { status: 400 });
  return Response.json((await landmarkCatalogue()).search(query), { headers: { "Cache-Control": A_DAY } });
}
