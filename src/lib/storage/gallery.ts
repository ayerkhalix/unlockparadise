import { z } from "zod";
import { imageWidths } from "@/lib/image-delivery";
import { storedImage, type StoredImage } from "./variants";

const width = z.coerce.number().refine((n) => imageWidths.some((w) => w === n));
export const galleryRequest = z.object({
  ids: z
    .string()
    .max(24 * 37)
    .transform((s) => s.split(","))
    .pipe(z.array(z.uuid()).min(1).max(24))
    .transform((ids) => [...new Set(ids)]),
  width,
  full_width: width.optional(),
});

export type GalleryRow = StoredImage & {
  id: string;
  media_files: StoredImage[];
};

export function galleryFiles(
  rows: GalleryRow[],
  widths: number[],
  originals: boolean,
) {
  return rows.flatMap((row) => {
    if (
      row.status !== "ready" ||
      !["destination-public", "destination-private"].includes(row.bucket)
    )
      return [];
    return [...new Set(widths)].map((width) => {
      const file = originals ? row : storedImage(row, row.media_files, width);
      return { id: row.id, width, bucket: file.bucket, path: file.object_path };
    });
  });
}
