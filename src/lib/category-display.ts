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
  const rules = area && display?.[area];
  if (!rules) return [...categories];
  return categories.flatMap((category) => {
    const rule = rules[category.slug];
    if (rule?.visible === false) return [];
    if (!rule?.image) return [category];
    return [
      {
        ...category,
        image: rule.image,
        imageAspectRatio: rule.imageAspectRatio,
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
