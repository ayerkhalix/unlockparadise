import { z } from "zod";
import { api, ApiError, databaseError } from "@/lib/http";
import { serverSupabase } from "@/lib/supabase/server";
import { legacyImage } from "@/lib/storage/legacy";
import { mediaAvailable } from "@/lib/media-availability";
import { imageWidths } from "@/lib/image-delivery";
import { storedImage } from "@/lib/storage/variants";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(async () => {
    const { id } = await params;
    z.string().uuid().parse(id);
    const { searchParams } = new URL(request.url);
    const variant = searchParams.get("variant");
    if (variant)
      z.string()
        .regex(/^[a-z0-9_-]{1,40}$/)
        .parse(variant);
    const width = Number(searchParams.get("width"));
    const db = await serverSupabase(request);
    const result = await db
      .from("media")
      .select(
        "bucket,object_path,status,original_path,mime_type,checksum,width,height,media_files(bucket,object_path,status,mime_type,width,height,variant)",
      )
      .eq("id", id)
      .eq("media_files.status", "ready")
      .neq("media_files.bucket", "media-archive")
      .limit(40, { referencedTable: "media_files" })
      .maybeSingle();
    databaseError(result.error);
    if (!result.data) throw new ApiError(404, "Image unavailable.");
    if (!mediaAvailable(result.data))
      throw new ApiError(404, "Image unavailable.");
    if (result.data.status === "legacy") return legacyImage(result.data);
    if (result.data.status !== "ready")
      throw new ApiError(404, "Image unavailable.");
    const file =
      process.env.MEDIA_STORED_VARIANTS === "off"
        ? result.data
        : storedImage(
            result.data,
            result.data.media_files,
            imageWidths.includes(width as (typeof imageWidths)[number])
              ? width
              : undefined,
            variant,
          );
    if (result.data.bucket === "destination-public") {
      const { data } = db.storage
        .from(file.bucket)
        .getPublicUrl(file.object_path);
      return new Response(null, {
        status: 307,
        headers: {
          Location: data.publicUrl,
          "Cache-Control": "public,max-age=300",
        },
      });
    }
    const { data, error } = await db.storage
      .from(file.bucket)
      .createSignedUrl(file.object_path, 60);
    if (error || !data) throw new ApiError(503, "Image unavailable.");
    return new Response(null, {
      status: 307,
      headers: {
        Location: data.signedUrl,
        "Cache-Control": "private,no-store",
        Vary: "Cookie, Authorization",
      },
    });
  });
}
