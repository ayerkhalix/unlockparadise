import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { backendConfigured } from "@/lib/supabase/config";
import { serverSupabase } from "@/lib/supabase/server";
import { canView, destinationRepository, viewerTier } from "@/lib/destinations";
import { DestinationGate } from "@/components/destination-gate";
import { DestinationDetail } from "@/components/destination-detail";
import {
  destinationSocialMetadata,
  readSocialPreview,
} from "@/lib/social-preview";

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (backendConfigured()) {
    const preview = await readSocialPreview(slug, true);
    return preview
      ? destinationSocialMetadata(preview)
      : { title: "Destination", robots: { index: false, follow: false } };
  }
  const place = await destinationRepository.getBySlug(slug);
  return {
    robots:
      place?.requiredTier === "explorer-plus"
        ? { index: false, follow: false }
        : undefined,
    title:
      place?.requiredTier === "explorer-plus"
        ? "Explorer+ destination"
        : place?.title || "Destination",
  };
}
export default async function PlacePage({ params }: Props) {
  const { slug } = await params;
  const place = await destinationRepository.getBySlug(slug);
  if (!place) {
    if (backendConfigured()) {
      const alias = await (
        await serverSupabase()
      )
        .from("place_redirects")
        .select("places(id,slug,vip_content)")
        .eq("slug", slug)
        .maybeSingle();
      const target = alias.data?.places as unknown as {
        id: string;
        slug: string;
        vip_content: boolean;
      } | null;
      if (target)
        permanentRedirect(
          `/place/${target.vip_content ? target.id : target.slug}/`,
        );
    }
    notFound();
  }
  const tier = await viewerTier();
  if (
    place.requiredTier === "explorer-plus" &&
    place.uuid &&
    place.uuid !== slug
  )
    redirect(`/place/${place.uuid}/`);
  // Check on the server BEFORE creating a client gallery/map or serializing props.
  return canView(place, tier) ? (
    <DestinationDetail place={place} tier={tier} />
  ) : (
    <DestinationGate place={place} tier={tier} />
  );
}
