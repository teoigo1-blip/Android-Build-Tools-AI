import { CITY_PATH } from "@/lib/city-path";
import type { Metadata } from "next";
import { CityMaker } from "@/components/city-maker/maker";
import { areaQuery, coordinates, NOWHERE, readPlace, parseArea, type Area } from "@/lib/city-maker/area";
import { cardPath } from "@/lib/city-maker/card-url";
import { LOOK } from "@/lib/city-maker/looks";
import { drawnBase } from "@/lib/city-maker/view";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function read(searchParams: Props["searchParams"]) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) if (typeof value === "string") params.set(key, value);
  const place = readPlace(params);
  return { area: parseArea(params, place), shared: !!place };
}

/** What the link shows, for whoever cannot see the picture. */
function describe(area: Area) {
  const place = area.name === NOWHERE ? coordinates(area) : area.name;
  const across = area.size < 1000 ? `${area.size} m` : `${area.size / 1000} km`;
  const ending = { snow: ", in the snow", sunset: ", at sunset", night: ", at night", blueprint: ", as a blueprint", day: "" }[area.look];
  return `3D scale model of ${place} seen from above, ${across} across${ending}`;
}

function titleOf({ name, look }: Area) {
  if (look !== "snow") return `${name} in 3D`;
  // "In the snow" suits towns and monuments alike; "snowing in Eiffel Tower" does not.
  return name === NOWHERE ? "It's snowing somewhere" : `${name}, in the snow`;
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { area, shared } = await read(searchParams);
  const title = shared ? titleOf(area) : "Your city in 3D";
  const description = "Type any place in the world and get it as a 3D postcard. Free, in your browser, no sign-up.";
  const image = {
    // Without a place too: the page opens on one, and its look changes with the season.
    url: cardPath(area),
    width: 1200,
    height: 630,
    alt: describe(area),
  };
  return {
    title,
    description,
    metadataBase: new URL("https://projects.danimarin.dev"),
    alternates: { canonical: CITY_PATH },
    openGraph: { type: "website", url: shared ? `${CITY_PATH}?${areaQuery(area)}` : CITY_PATH, title, description, images: [image] },
    twitter: { card: "summary_large_image", creator: "@danimarindev", title, description, images: [image] },
  };
}

export default async function CityPage({ searchParams }: Props) {
  const { area } = await read(searchParams);
  return <CityMaker initial={area} base={drawnBase(LOOK[area.look])} />;
}
