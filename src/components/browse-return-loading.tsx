"use client";

import { usePathname } from "next/navigation";
import { LoadingStatus } from "./ui/skeleton";

export function BrowseReturnLoading() {
  const path = usePathname();
  return (
    <div className="browse-return-loading">
      <LoadingStatus
        label={
          path === "/"
            ? "Returning to the Palawan map…"
            : "Returning to your place…"
        }
      />
    </div>
  );
}
