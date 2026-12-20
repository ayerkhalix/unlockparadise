import { api, ApiError, databaseError, json } from "@/lib/http";
import { requireSession } from "@/lib/auth/session";
import {
  galleryFiles,
  galleryRequest,
  type GalleryRow,
} from "@/lib/storage/gallery";

export async function GET(request: Request) {
  return api(async () => {
    const { ids, width, full_width } = galleryRequest.parse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    // Use the caller's permissions for both metadata and Storage signing.
    const { db } = await requireSession(request);
    const result = await db
      .from("media")
      .select(
        "id,bucket,object_path,status,mime_type,width,height,media_files(bucket,object_path,status,mime_type,width,height,variant)",
      )
      .in("id", ids)
      .eq("status", "ready")
      .in("bucket", ["destination-private", "destination-public"])
      .eq("media_files.status", "ready")
      .neq("media_files.bucket", "media-archive")
      .limit(40, { referencedTable: "media_files" })
      .returns<GalleryRow[]>();
    databaseError(result.error);
    const files = galleryFiles(
      result.data ?? [],
      [width, full_width ?? width],
      process.env.MEDIA_STORED_VARIANTS === "off",
    );
    const paths = [
      ...new Set(
        files
          .filter((file) => file.bucket === "destination-private")
          .map((file) => file.path),
      ),
    ];
    const urls = new Map<string, string>();
    if (paths.length) {
      const signed = await db.storage
        .from("destination-private")
        .createSignedUrls(paths, 60);
      if (signed.error)
        throw new ApiError(503, "Gallery temporarily unavailable.");
      for (const item of signed.data) {
        if (!item.error && item.path && item.signedUrl)
          urls.set(item.path, item.signedUrl);
      }
    }
    return json({
      data: files.flatMap(({ id, width, bucket, path }) => {
        const url =
          bucket === "destination-public"
            ? db.storage.from(bucket).getPublicUrl(path).data.publicUrl
            : urls.get(path);
        return url ? [{ id, width, url }] : [];
      }),
    });
  });
}
