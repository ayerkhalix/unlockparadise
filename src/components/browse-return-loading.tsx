"use client";

import { usePathname } from "next/navigation";
import { ArchiveLoading, HomeLoadingStatus } from "./route-loading-layouts";

export function BrowseReturnLoading() {
  const path = usePathname();
  return (
    <div className="browse-return-loading">
      {path === "/" ? (
        <HomeLoadingStatus returning />
      ) : (
        <ArchiveLoading returning />
      )}
    </div>
  );
}
