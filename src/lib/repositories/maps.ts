import { mediaAvailable } from "@/lib/media-availability";
import "server-only";
import { taxonomy } from "./places";
import { privilegedSupabase, serverSupabase } from "@/lib/supabase/server";
import type { MapConfiguration } from "@/components/palawan-map";
import {
  optsIntoCategories,
  isMissingAreaCategoryTable,
  type CategoryDisplayByArea,
} from "@/lib/category-display";
import { databaseError } from "@/lib/http";
import type { SupabaseClient } from "@supabase/supabase-js";
function mapTerms(terms: Awaited<ReturnType<typeof taxonomy>>) {
  return {
    areas: terms.areas
      .filter((a) => a.visible && a.latitude !== null && a.longitude !== null)
      .map((a) => ({
        name: a.name,
        slug: a.slug,
        coords: [Number(a.longitude), Number(a.latitude)],
        desc: a.description,
        zoom: Number(a.map_zoom ?? 13),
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
        : "",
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

async function categoryDisplayByArea(
  client: SupabaseClient,
  pendingTerms: Promise<Awaited<ReturnType<typeof taxonomy>>>,
) {
  const result = await client
    .from("area_category_display")
    .select(
      "area:areas!inner(slug),category:categories!inner(slug),visible,media(id,status,width,height)",
    )
    .eq("area.visible", true)
    .returns<AreaCategoryRow[]>();
  if (!isMissingAreaCategoryTable(result.error)) databaseError(result.error);
  const terms = await pendingTerms;
  // Older clients also understand explicit false rules, including for future categories.
  const display: CategoryDisplayByArea = Object.fromEntries(
    terms.areas
      .filter((a) => a.visible && optsIntoCategories(a))
      .map((a) => [
        a.slug,
        Object.fromEntries(
          terms.categories.map((c) => [c.slug, { visible: false }]),
        ),
      ]),
  );
  for (const { area, category, visible, media } of result.data ?? []) {
    const image = mediaAvailable(media) ? `/api/media/${media.id}/` : undefined;
    if (visible && !image && !Object.hasOwn(display, area.slug)) continue;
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

export async function mapMetadata(
  client: SupabaseClient,
  existingTerms?: Awaited<ReturnType<typeof taxonomy>>,
) {
  const pendingTerms = existingTerms
    ? Promise.resolve(existingTerms)
    : taxonomy(client);
  const [terms, areaCategoryDisplay] = await Promise.all([
    pendingTerms,
    categoryDisplayByArea(client, pendingTerms),
  ]);
  return { ...mapTerms(terms), areaCategoryDisplay };
}
export async function mapConfiguration(
  client?: SupabaseClient,
  existingTerms?: Awaited<ReturnType<typeof taxonomy>>,
): Promise<MapConfiguration> {
  const db = client || (await serverSupabase());
  const [terms, counts] = await Promise.all([
    mapMetadata(db, existingTerms),
    discoveryCounts(),
  ]);
  return {
    ...terms,
    categoryCounts: counts.categoryCounts,
    availability: Object.fromEntries(
      terms.areas.map((a) => [a.slug, counts.availability[a.slug] ?? {}]),
    ),
  };
}

export async function discoveryCounts() {
  const { data, error } = await privilegedSupabase().rpc(
    "discovery_category_counts",
  );
  databaseError(error);
  return data as Required<
    Pick<MapConfiguration, "availability" | "categoryCounts">
  >;
}
