import "server-only";
import { createHash } from "node:crypto";
import type { Metadata } from "next";
import { z } from "zod";
import { associationFocalPoint } from "@/lib/focal-point";
import { safeHtml } from "@/lib/html";
import { databaseError } from "@/lib/http";
import { mediaAvailable } from "@/lib/media-availability";
import { isFixtureContent } from "@/lib/release-content";
import { storedImage, type StoredImage } from "@/lib/storage/variants";
import { appOrigin } from "@/lib/supabase/config";
import { privilegedSupabase } from "@/lib/supabase/server";

const coverBucket = ["destination-public", "destination-private"];
const coverSelection =
  "place_media(media_id,focal_x,focal_y,media!place_media_media_id_fkey(bucket,object_path,status,checksum,mime_type,width,height,original_path))";
const defaultDescription =
  "Explore this destination in Palawan with Unlock Paradise.";
const exclusiveTitle = "Explorer+ Exclusive Destination";
const exclusiveDescription =
  "Discover hidden paradise with Explorer+ membership.";
const siteName = "Unlock Paradise";
const shareTagline = "The side of Palawan they didn’t tell you.";
const exclusiveShareTagline = "Discover the side of Palawan they didn’t tell you.";

export const socialPreviewSize = { width: 1200, height: 630 };
export const socialPreviewFallback = "/site/social-preview-fallback.jpg";

type Cover = {
  media_id: string;
  focal_x?: number;
  focal_y?: number;
  media: StoredImage | null;
};
type Preview = {
  id: string;
  title: string;
  slug: string;
  vip_content: boolean;
  place_media: Cover[];
  place_details?: {
    excerpt: string;
    description: string;
    seo?: { title?: unknown; description?: unknown; canonical?: unknown } | null;
  } | null;
};

export function destinationShareUrl(id: string) {
  return new URL(`/place/${encodeURIComponent(id)}/`, appOrigin()).href;
}

// This projection is deliberately independent of the viewer's cookies and tier.
// Location fields, reviews, and gallery photos stay out of this projection.
export async function readSocialPreview(
  identifier: string,
  includeDescription = false,
): Promise<Preview | null> {
  if (identifier.length > 240) return null;
  const { data, error } = await privilegedSupabase()
    .from("places")
    .select(
      `id,title,slug,vip_content,${coverSelection}${
        includeDescription ? ",place_details(excerpt,description,seo)" : ""
      }`,
    )
    .eq(z.uuid().safeParse(identifier).success ? "id" : "slug", identifier)
    .eq("status", "publish")
    .contains("listing_types", ["destination"])
    .eq("place_media.kind", "cover")
    .order("position", { referencedTable: "place_media" })
    .limit(1, { referencedTable: "place_media" })
    .maybeSingle();
  databaseError(error);
  const preview = data as unknown as Preview | null;
  return preview && !isFixtureContent(preview) ? preview : null;
}

export function socialCover(preview: Preview) {
  const cover = preview.place_media[0];
  const media = cover?.media;
  if (!mediaAvailable(media) || !coverBucket.includes(media.bucket))
    return null;
  if (
    media.status === "legacy" &&
    (media.bucket !== "destination-public" ||
      !media.original_path ||
      !process.env.LEGACY_PUBLIC_MEDIA_BASE_URL)
  )
    return null;
  return { id: cover.media_id, media, focus: associationFocalPoint(cover) };
}

export function socialImageVersion(
  preview: Preview,
  cover: NonNullable<ReturnType<typeof socialCover>>,
) {
  const { media } = cover;
  return createHash("sha256")
    .update(
      JSON.stringify([
        "social-jpeg-v2",
        preview.id,
        preview.vip_content,
        cover.id,
        media.bucket,
        media.object_path,
        media.original_path,
        media.checksum,
        media.status,
        cover.focus.x,
        cover.focus.y,
      ]),
    )
    .digest("hex");
}

export async function socialCoverFile(
  cover: NonNullable<ReturnType<typeof socialCover>>,
) {
  const db = privilegedSupabase();
  const { data, error } = await db
    .from("media_files")
    .select("bucket,object_path,status,mime_type,width,height,variant")
    .eq("media_id", cover.id)
    .eq("bucket", cover.media.bucket)
    .eq("status", "ready")
    .limit(40);
  databaseError(error);
  return storedImage(cover.media, data || [], socialPreviewSize.width);
}

function shortDescription(value: unknown) {
  if (typeof value !== "string") return "";
  const text = safeHtml(value)
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[\da-f]+);/gi, (match) => {
      const entity = match.slice(1, -1).toLowerCase();
      if (entity.startsWith("#")) {
        const hexadecimal = entity.startsWith("#x");
        const point = parseInt(
          entity.slice(hexadecimal ? 2 : 1),
          hexadecimal ? 16 : 10,
        );
        return point > 31 && point <= 0x10ffff
          ? String.fromCodePoint(point)
          : " ";
      }
      return (
        {
          amp: "&",
          quot: '"',
          apos: "'",
          lt: "<",
          gt: ">",
          nbsp: " ",
        } as Record<string, string>
      )[entity];
    })
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= 160) return text;
  const prefix = text.slice(0, 159);
  return `${prefix.slice(0, prefix.lastIndexOf(" ") > 120 ? prefix.lastIndexOf(" ") : undefined).trimEnd()}…`;
}

export function destinationSocialMetadata(preview: Preview): Metadata {
  const title = preview.vip_content ? exclusiveTitle : preview.title;
  const shareTitle = preview.vip_content ? siteName : preview.title;
  const shareDescription = preview.vip_content
    ? exclusiveShareTagline
    : shareTagline;
  const details = preview.vip_content ? null : preview.place_details;
  const description = preview.vip_content
    ? exclusiveDescription
    : shortDescription(details?.seo?.description) ||
      shortDescription(details?.excerpt) ||
      shortDescription(details?.description) ||
      defaultDescription;
  const url = destinationShareUrl(preview.id);
  const canonical = typeof details?.seo?.canonical === "string"
    ? z.url({ protocol: /^https$/ }).safeParse(details.seo.canonical)
    : undefined;
  const cover = socialCover(preview);
  const imageUrl = cover
    ? new URL(
        `/api/social-preview/${preview.id}/?v=${socialImageVersion(preview, cover)}`,
        url,
      ).href
    : new URL(socialPreviewFallback, url).href;
  const image = {
    url: imageUrl,
    type: "image/jpeg",
    alt: shareTitle,
    ...socialPreviewSize,
  };
  return {
    title: shortDescription(details?.seo?.title) || title,
    description,
    alternates: { canonical: canonical?.success ? canonical.data : url },
    robots: preview.vip_content ? { index: false, follow: false } : undefined,
    openGraph: {
      title: shareTitle,
      description: shareDescription,
      url,
      type: "website",
      siteName,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description: shareDescription,
      images: [image],
    },
  };
}
