import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { focalCoverRegion } from "@/lib/focal-point";
import { api, ApiError, boundedBody } from "@/lib/http";
import { legacyPublicUrl } from "@/lib/media-availability";
import {
  readSocialPreview,
  socialCover,
  socialCoverFile,
  socialImageVersion,
  socialPreviewFallback,
  socialPreviewSize,
} from "@/lib/social-preview";
import { privilegedSupabase } from "@/lib/supabase/server";

const maxSourceBytes = 20 * 1024 * 1024;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(async () => {
    const { id } = await params;
    if (!z.uuid().safeParse(id).success)
      throw new ApiError(404, "Preview unavailable.");
    const preview = await readSocialPreview(id);
    if (!preview) throw new ApiError(404, "Preview unavailable.");
    const cover = socialCover(preview);
    const headers = new Headers({
      "Content-Type": "image/jpeg",
      "Content-Disposition": 'inline; filename="destination-preview.jpg"',
      "Cache-Control": "public, max-age=0, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    });
    const fallback = async () => {
      headers.set("Cache-Control", "no-store");
      headers.delete("ETag");
      return new Response(
        new Uint8Array(
          await readFile(join(process.cwd(), "public", socialPreviewFallback)),
        ),
        { headers },
      );
    };
    if (!cover) return fallback();

    const version = socialImageVersion(preview, cover);
    const etag = `"${version}"`;
    // Publication and the current association were checked before allowing a hit.
    if (request.headers.get("if-none-match") === etag) {
      headers.set("ETag", etag);
      return new Response(null, { status: 304, headers });
    }
    const cache = privilegedSupabase().storage.from("destination-private");
    const cachePath = `social-previews/${version}.jpg`;
    const cached = await cache.download(cachePath);
    if (cached.data) {
      headers.set("ETag", etag);
      return new Response(cached.data, { headers });
    }

    let source: Uint8Array;
    if (cover.media.status === "legacy") {
      try {
        const response = await fetch(
          legacyPublicUrl(
            process.env.LEGACY_PUBLIC_MEDIA_BASE_URL!,
            cover.media.original_path!,
          ),
          {
            redirect: "error",
            signal: AbortSignal.timeout(8000),
            cache: "no-store",
          },
        );
        if (!response.ok) return fallback();
        source = await boundedBody(response, maxSourceBytes);
      } catch {
        return fallback();
      }
    } else {
      const file = await socialCoverFile(cover);
      const download = await privilegedSupabase()
        .storage.from(file.bucket)
        .download(file.object_path);
      if (!download.data || download.data.size > maxSourceBytes)
        return fallback();
      source = new Uint8Array(await download.data.arrayBuffer());
    }

    let image: Buffer;
    try {
      const photo = sharp(source, { limitInputPixels: 60000000 });
      const {
        autoOrient: { width, height },
      } = await photo.metadata();
      const region = focalCoverRegion(
        width,
        height,
        cover.focus,
        socialPreviewSize.width / socialPreviewSize.height,
      );
      image = await photo
        .autoOrient()
        .extract(region)
        .resize({ ...socialPreviewSize, fit: "cover" })
        .flatten({ background: "#11202a" })
        // Re-encode without EXIF, GPS, IPTC, XMP, or the source filename.
        .jpeg({ quality: 88, mozjpeg: true })
        .toBuffer();
    } catch {
      return fallback();
    }
    // Concurrent requests may render the same version. The first upload wins.
    await cache.upload(cachePath, image, {
      contentType: "image/jpeg",
      cacheControl: "31536000",
      upsert: false,
    });
    headers.set("ETag", etag);
    return new Response(new Uint8Array(image), { headers });
  });
}
