// Legacy WordPress rows can also be imported after the area migration.
export function optsIntoCategories(area: {
  categories_opt_in?: unknown;
  legacy_id?: unknown;
}) {
  return area.categories_opt_in === true && area.legacy_id == null;
}

export type CategoryDisplayByArea = Record<
  string,
  Record<
    string,
    { visible: boolean; image?: string; imageAspectRatio?: number }
  >
>;

export function categoriesForArea<
  T extends { slug: string; image: string; imageAspectRatio?: number },
>(
  categories: readonly T[],
  area?: string,
  display?: CategoryDisplayByArea,
): T[] {
  const rules = area ? display?.[area] : undefined;
  const areaCovers = Object.values(display ?? {});
  return categories.flatMap((category) => {
    const rule = rules?.[category.slug];
    if (rule?.visible === false) return [];
    const cover = rule?.image
      ? rule
      : category.image
        ? undefined
        : areaCovers
            .map((entry) => entry[category.slug])
            .find((entry) => entry?.visible && entry.image);
    if (!cover?.image) return [category];
    return [
      {
        ...category,
        image: cover.image,
        imageAspectRatio: cover.imageAspectRatio,
      },
    ];
  });
}

export function isMissingAreaCategoryTable(
  error: { code: string; message: string } | null,
) {
  return (
    (error?.code === "PGRST205" || error?.code === "42P01") &&
    error.message.includes("area_category_display")
  );
}
