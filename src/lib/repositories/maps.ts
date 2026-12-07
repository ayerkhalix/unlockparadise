import { mediaAvailable } from "@/lib/media-availability";
import "server-only";
import { findPlaces, taxonomy } from "./places";
import { serverSupabase } from "@/lib/supabase/server";
import type { MapConfiguration } from "@/components/palawan-map";
import { isMissingAreaCategoryTable, type CategoryDisplayByArea } from "@/lib/category-display";
import { databaseError } from "@/lib/http";
import type { SupabaseClient } from "@supabase/supabase-js";
import originalMap from "@/data/map.json";
function mapTerms(terms: Awaited<ReturnType<typeof taxonomy>>) {
  return {
    areas: terms.areas
      .filter(
        (a) =>
          a.visible &&
          a.latitude !== null &&
          a.longitude !== null &&
          originalMap.areas.some((anchor) => anchor.slug === a.slug),
      )
      .map((a) => ({
        name: a.name,
        slug: a.slug,
        coords: [Number(a.longitude), Number(a.latitude)],
        desc: a.description,
      })),
    categories: terms.categories.map((c) => ({
      name: c.name,
      slug: c.slug,
      displayOrder: c.display_order,
      imageAspectRatio:
        c.taxonomy_media?.[0]?.media?.width && c.taxonomy_media[0].media.height
          ? c.taxonomy_media[0].media.width / c.taxonomy_media[0].media.height
          : undefined,
      image: mediaAvailable(c.taxonomy_media?.[0]?.media)
        ? `/api/media/${c.taxonomy_media[0].media.id}/`
        : originalMap.categories.find((category) => category.slug === c.slug)
            ?.image || "",
    })),
  };
}
type AreaCategoryRow = {
  area: { slug: string };
  category: { slug: string };
  visible: boolean;
  media: {
    id: string;
    status: string;
    width: number | null;
    height: number | null;
  } | null;
};

export async function categoryDisplayByArea(client?: SupabaseClient) {
  const db = client || (await serverSupabase());
  const result = await db
    .from("area_category_display")
    .select(
      "area:areas!inner(slug),category:categories!inner(slug),visible,media(id,status,width,height)",
    )
    .eq("area.visible", true)
    .returns<AreaCategoryRow[]>();
  if (isMissingAreaCategoryTable(result.error)) return {};
  databaseError(result.error);

  const display: CategoryDisplayByArea = {};
  for (const { area, category, visible, media } of result.data ?? []) {
    const image = mediaAvailable(media) ? `/api/media/${media.id}/` : undefined;
    if (visible && !image) continue;
    if (!Object.hasOwn(display, area.slug)) display[area.slug] = {};
    display[area.slug][category.slug] = {
      visible,
      image,
      imageAspectRatio:
        image && media?.width && media.height
          ? media.width / media.height
          : undefined,
    };
  }
  return display;
}

export async function mapMetadata(client: SupabaseClient) {
  const [terms, areaCategoryDisplay] = await Promise.all([
    taxonomy(client),
    categoryDisplayByArea(client),
  ]);
  return { ...mapTerms(terms), areaCategoryDisplay };
}
export async function mapConfiguration(
  client?: SupabaseClient,
): Promise<MapConfiguration> {
  const db = client || (await serverSupabase());
  const [terms, summary] = await Promise.all([
    mapMetadata(db),
    findPlaces({ limit: 500 }, db),
  ]);
  const places = summary;
  const availability: Record<string, Record<string, number>> = {};
  const categoryCounts: Record<string, number> = {};
  for (const place of places)
    for (const category of place.place_categories)
      categoryCounts[category.categories.slug] =
        (categoryCounts[category.categories.slug] || 0) + 1;
  for (const place of places)
    for (const area of place.place_areas)
      for (const category of place.place_categories) {
        availability[area.areas.slug] ??= {};
        availability[area.areas.slug][category.categories.slug] =
          (availability[area.areas.slug][category.categories.slug] || 0) + 1;
      }
  return {
    ...terms,
    availability,
    categoryCounts,
  };
}
