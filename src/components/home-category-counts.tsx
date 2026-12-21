"use client";

import { useEffect } from "react";
import type { MapConfiguration } from "./palawan-map";

/** Live counts enhance the static hero without delaying its first paint. */
export function HomeCategoryCounts({ data }: { data: MapConfiguration }) {
  useEffect(() => {
    for (const chip of document.querySelectorAll<HTMLElement>(
      "[data-home-category]",
    )) {
      const category = data.categories.find(
        (c) => c.slug === chip.dataset.homeCategory,
      );
      if (!category) continue;
      if (!data.categoryCounts) continue;
      const count = data.categoryCounts[category.slug] ?? 0;
      const label = `${count} ${count === 1 ? "destination" : "destinations"}`;
      chip.dataset.tooltip = label;
      chip.setAttribute("aria-label", `${category.name}: ${label}`);
    }
  }, [data]);
  return null;
}
