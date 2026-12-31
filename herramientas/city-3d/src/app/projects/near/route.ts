import { A_DAY } from "@/lib/cache";
import { readPlace, SIZES } from "@/lib/city-maker/area";
import { landmarkCatalogue } from "@/lib/city-maker/landmark-files";

/** The models that a square may show: `at` and `size` are those of the links. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams, place = readPlace(params);
  const size = SIZES.find((s) => String(s) === params.get("size"));
  if (!place || !size) return new Response(null, { status: 400 });
  return Response.json((await landmarkCatalogue()).near({ ...place, size }), { headers: { "Cache-Control": A_DAY } });
}
