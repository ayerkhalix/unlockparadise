import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { databaseError } from "@/lib/http";
import { planningPlace } from "./planning";

export async function nearbyDestinations(db: SupabaseClient, placeId: string) {
  const result = await db
    .from("place_recommendations")
    .select(
      "recommendation_type,recommended:places!place_recommendations_recommended_place_id_fkey(id,title,slug,status,vip_content,place_areas(areas(id,name,slug)),place_categories(categories(name,slug)),place_media(kind,position,focal_x,focal_y,media(id,status)),place_details(excerpt))",
    )
    .eq("source_place_id", placeId)
    .order("position");
  databaseError(result.error);
  return (result.data ?? []).flatMap((row) => {
    const place = planningPlace(row.recommended);
    if (!place) return [];
    return [
      {
        id: place.id,
        slug: place.slug,
        title: place.title,
        area: place.area,
        category: row.recommendation_type || place.category,
        image: place.image,
        vip: place.vip,
        excerpt:
          (
            row.recommended as unknown as {
              place_details?: { excerpt?: string };
            }
          )?.place_details?.excerpt || "",
      },
    ];
  });
}
