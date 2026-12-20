import sharp from "sharp";
import { createHash } from "node:crypto";
import { z } from "zod";
import { api, ApiError, databaseError } from "@/lib/http";
import { privilegedSupabase } from "@/lib/supabase/server";
import { associationFocalPoint, focalCoverRegion } from "@/lib/focal-point";
import { imageWidths } from "@/lib/image-delivery";
import { storedImage, type StoredImage } from "@/lib/storage/variants";
import { previewCache } from "@/lib/storage/preview-cache";

const readPreview = previewCache(24 * 1024 * 1024);

/** Public, deliberately limited cover preview. Never redirect to a private object or disclose its path. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(async () => {
    const { id } = await params;
    z.uuid().parse(id);
    const requestedWidth = new URL(request.url).searchParams.get("width");
    const width = requestedWidth === null ? 1920 : Number(requestedWidth);
    z.number()
      .refine((value) =>
        imageWidths.includes(value as (typeof imageWidths)[number]),
      )
      .parse(width);
    const db = privilegedSupabase();
    const place = await db
      .from("places")
      .select(
        "place_media(media_id,focal_x,focal_y,media!place_media_media_id_fkey(bucket,object_path,status,checksum,mime_type,width,height))",
      )
      .eq("id", id)
      .eq("status", "publish")
      .contains("listing_types", ["destination"])
      .eq("place_media.kind", "cover")
      .order("position", { referencedTable: "place_media" })
      .limit(1, { referencedTable: "place_media" })
      .maybeSingle();
    databaseError(place.error);
    const cover = place.data?.place_media[0];
    // Supabase returns a single related row here, via place_media.media_id.
    const media = cover?.media as unknown as StoredImage | null | undefined;
    if (
      !cover ||
      media?.status !== "ready" ||
      !["destination-public", "destination-private"].includes(media.bucket)
    )
      throw new ApiError(404, "Preview unavailable.");
    const focus = associationFocalPoint(cover);
    const signature = createHash("sha256")
      .update(
        JSON.stringify([
          "preview-v3",
          width,
          cover.media_id,
          media.checksum,
          focus.x,
          focus.y,
        ]),
      )
      .digest("hex");
    const previewPath = `previews/${signature}.webp`;
    const headers = {
      "Content-Type": "image/webp",
      "Cache-Control": "private,max-age=0,must-revalidate",
      ETag: `"${signature}"`,
      "X-Content-Type-Options": "nosniff",
    };
    // Publication and current cover were checked before allowing a conditional hit.
    if (request.headers.get("if-none-match") === headers.ETag)
      return new Response(null, { status: 304, headers });
    const body = await readPreview(signature, async () => {
      const stored = await db.storage
        .from("destination-public")
        .download(previewPath);
      if (!stored.error && stored.data)
        return new Uint8Array(await stored.data.arrayBuffer());
      const variants = await db
        .from("media_files")
        .select("bucket,object_path,status,mime_type,width,height,variant")
        .eq("media_id", cover.media_id)
        .eq("bucket", media.bucket)
        .eq("status", "ready")
        .limit(40);
      databaseError(variants.error);
      const file = storedImage(media, variants.data || [], width);
      const download = await db.storage
        .from(file.bucket)
        .download(file.object_path);
      if (
        download.error ||
        !download.data ||
        download.data.size > 20 * 1024 * 1024
      )
        throw new ApiError(404, "Preview unavailable.");
      const source = sharp(Buffer.from(await download.data.arrayBuffer()), {
        limitInputPixels: 60000000,
      });
      const metadata = await source.metadata();
      const rotated = metadata.orientation != null && metadata.orientation >= 5;
      const sourceWidth = (rotated ? metadata.height : metadata.width) || 1,
        height = (rotated ? metadata.width : metadata.height) || 1;
      let pipeline = source.rotate();
      if (focus.x !== 50 || focus.y !== 50)
        pipeline = pipeline.extract(
          focalCoverRegion(sourceWidth, height, focus),
        );
      const image = await pipeline
        .withIccProfile("srgb")
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 88 })
        .toBuffer();
      const saved = await db.storage
        .from("destination-public")
        .upload(previewPath, image, {
          contentType: "image/webp",
          cacheControl: "31536000",
          upsert: false,
        });
      if (
        saved.error &&
        !["400", "409"].includes(
          String((saved.error as { statusCode?: string }).statusCode),
        )
      ) {
        // Keep the usable preview if Storage is temporarily unable to persist it.
        headers["Cache-Control"] = "private,no-store";
      }
      return new Uint8Array(image);
    });
    return new Response(body, { headers });
  });
}
