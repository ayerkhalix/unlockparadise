import { cache } from "react";
import { notFound } from "next/navigation";
import { mediaAvailable } from "@/lib/media-availability";
import { mapConfiguration } from "@/lib/repositories/maps";
import { taxonomy } from "@/lib/repositories/places";

// Share the same visibility rules between the layout and the page in this request.
export const areaMenu = cache(async (slug: string) => {
  const terms = await taxonomy();
  const area = terms.areas.find((a) => a.visible && a.slug === slug);
  if (!area) notFound();
  const map = await mapConfiguration(undefined, terms);
  const display = map.areaCategoryDisplay?.[slug];
  const categories = terms.categories
    .filter((c) => display?.[c.slug]?.visible !== false)
    .map((c) => {
      const photo = c.taxonomy_media?.[0]?.media;
      return {
        slug: c.slug,
        name: c.name,
        available: (map.availability[slug]?.[c.slug] ?? 0) > 0,
        image:
          display?.[c.slug]?.image ??
          (mediaAvailable(photo) ? `/api/media/${photo.id}/` : undefined),
      };
    });
  return {
    area: { slug, name: area.name, description: area.description },
    categories,
  };
});
