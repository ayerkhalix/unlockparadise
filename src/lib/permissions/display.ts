export function fieldVisible(settings: Record<string, unknown>, field: string) {
  const value = settings["place_show_" + field];
  return value !== false && value !== 0 && value !== "0";
}
export function fieldHeading(
  settings: Record<string, unknown>,
  field: string,
  fallback: string,
) {
  const value = settings["place_heading_" + field];
  return typeof value === "string" && value.trim() ? value : fallback;
}
export function fieldDescription(
  settings: Record<string, unknown>,
  group: "asset" | "access",
  label: string,
) {
  const key = label.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  const value = settings[`place_${group}_desc_${key}`];
  return typeof value === "string" ? value : undefined;
}
export const guideDisplayFields = [
  "description",
  "gallery",
  "area_location",
  "travel_time",
  "accessible_by",
  "assets",
  "weekdays_crowd",
  "weekends_crowd",
] as const;

export function guideVisibility(settings: Record<string, unknown>) {
  return Object.fromEntries(
    guideDisplayFields.map((field) => [field, fieldVisible(settings, field)]),
  );
}

export function mergeGuideDisplay(
  settings: Record<string, unknown>,
  overrides: unknown,
) {
  if (!overrides || typeof overrides !== "object") return settings;
  const values = overrides as Record<string, unknown>;
  return {
    ...settings,
    ...Object.fromEntries(
      guideDisplayFields.flatMap((field) =>
        typeof values[field] === "boolean"
          ? [["place_show_" + field, values[field]]]
          : [],
      ),
    ),
  };
}
