import { placeInput } from "./validation";

type WorkingDraft = {
  body: unknown;
  base_updated_at: string;
  updated_at: string;
};

export function placeDraftProjection(
  row: Record<string, unknown>,
  draft: WorkingDraft,
) {
  const parsed = placeInput.safeParse(draft.body);
  if (!parsed.success) return null;
  const body = parsed.data;
  const media =
    (row.place_media as {
      media_id: string;
      focal_x?: number;
      focal_y?: number;
    }[]) ?? [];
  const photo = (id: string, kind: "cover" | "gallery", position: number) => {
    const prior = media.find((item) => item.media_id === id);
    return {
      media_id: id,
      kind,
      position,
      focal_x: body.focal_points?.[id]?.x ?? prior?.focal_x,
      focal_y: body.focal_points?.[id]?.y ?? prior?.focal_y,
    };
  };
  return {
    ...body,
    updated_at: draft.base_updated_at,
    working_draft_updated_at: draft.updated_at,
    live_status: row.status,
    place_details: { ...(row.place_details as object), ...body },
    place_areas: body.area_ids.map((area_id) => ({ area_id })),
    place_categories: body.category_ids.map((category_id) => ({ category_id })),
    place_media: [
      ...(body.cover_id ? [photo(body.cover_id, "cover", 0)] : []),
      ...body.gallery.map((id, index) => photo(id, "gallery", index)),
    ],
  };
}

export function placeWithWorkingDraft<T extends Record<string, unknown>>(
  row: T,
  draft: WorkingDraft,
) {
  const projection = placeDraftProjection(row, draft);
  return projection ? { ...row, ...projection } : row;
}
