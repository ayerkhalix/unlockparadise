import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { databaseError } from "@/lib/http";

export async function guideDisplaySettings(db: SupabaseClient) {
  const result = await db
    .from("app_settings")
    .select("value")
    .in("key", ["place_display", "asset_descriptions"]);
  databaseError(result.error);
  return Object.assign(
    {},
    ...(result.data ?? []).map((row) => row.value),
  ) as Record<string, unknown>;
}
