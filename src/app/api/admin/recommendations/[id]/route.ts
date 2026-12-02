import { z } from "zod";
import { api, databaseError, input, json, verifyOrigin } from "@/lib/http";
import { requireStaff } from "@/lib/auth/session";
import { recommendationInput } from "@/lib/validation";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Context) {
  return api(async () => {
    const { db } = await requireStaff(request);
    const id = z.uuid().parse((await params).id);
    const draft = await db
      .from("place_working_drafts")
      .select("body")
      .eq("place_id", id)
      .maybeSingle();
    databaseError(draft.error);
    const items = recommendationInput.safeParse(
      draft.data?.body?.recommendations,
    );
    if (items.success) {
      if (!items.data.length) return json({ data: [], workingDraft: true });
      const targets = await db
        .from("places")
        .select("id,title,slug,status")
        .in(
          "id",
          items.data.map((item) => item.place_id),
        );
      databaseError(targets.error);
      const places = new Map(
        (targets.data || []).map((place) => [place.id, place]),
      );
      return json({
        data: items.data.flatMap((item) => {
          const place = places.get(item.place_id);
          return place
            ? [{ place_id: item.place_id, type: item.type || "", place }]
            : [];
        }),
        workingDraft: true,
      });
    }
    const result = await db
      .from("place_recommendations")
      .select(
        "recommended_place_id,recommendation_type,place:places!place_recommendations_recommended_place_id_fkey(id,title,slug,status)",
      )
      .eq("source_place_id", id)
      .order("position");
    databaseError(result.error);
    return json({
      data: (result.data || []).map((r) => ({
        place_id: r.recommended_place_id,
        type: r.recommendation_type || "",
        place: r.place,
      })),
    });
  });
}
export async function POST(request: Request, { params }: Context) {
  return api(async () => {
    verifyOrigin(request);
    const { db } = await requireStaff(request);
    const id = z.uuid().parse((await params).id);
    const body = await input(
      request,
      z.object({
        items: recommendationInput,
      }),
    );
    const result = await db.rpc("save_recommendations", {
      source_id: id,
      items: body.items,
    });
    databaseError(result.error);
    return json({ saved: true });
  });
}
