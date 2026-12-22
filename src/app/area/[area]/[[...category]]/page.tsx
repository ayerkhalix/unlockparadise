import { notFound } from "next/navigation";
import { ArchiveBehavior } from "@/components/archive-behavior";
import { OriginalMarkup } from "@/components/original-markup";
import { fragment } from "@/lib/content";
import { viewerTier } from "@/lib/destinations";
import { findPlaces } from "@/lib/repositories/places";
import { archiveMarkup } from "@/lib/repositories/render";
import { backendConfigured } from "@/lib/supabase/config";
import { areaMenu } from "../area-menu";

type Props = PageProps<"/area/[area]/[[...category]]">;

export async function generateMetadata({ params }: Props) {
  const { area, category } = await params;
  return { title: (category?.[0] || area).replaceAll("-", " ") };
}

export default async function AreaPage({ params }: Props) {
  const { area, category } = await params;
  if (category && category.length > 1) notFound();
  const slug = category?.[0];
  let html = fragment(slug ? `area/${area}/${slug}` : `area/${area}`);
  if (backendConfigured()) {
    const menu = await areaMenu(area);
    if (slug && !menu.categories.some((c) => c.slug === slug)) notFound();
    const [places, tier] = await Promise.all([
      findPlaces({ area, category: slug, limit: 500, memberState: true }),
      viewerTier(),
    ]);
    // The shared layout owns the photo and title across category changes.
    const template = html || fragment("area/ppc-north/beaches")!;
    html = archiveMarkup(
      template.replace(
        /<header class="upd-feed__header\b[^>]*>[\s\S]*?<\/header>/,
        "",
      ),
      places,
      tier,
    );
  }
  if (!html) notFound();
  return (
    <>
      <OriginalMarkup html={html} />
      <ArchiveBehavior />
    </>
  );
}
