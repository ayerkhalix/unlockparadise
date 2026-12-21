"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { DestinationSkeleton } from "@/components/ui/destination-skeleton";
import {
  ItineraryLibraryHeading,
  ItineraryLibrarySkeleton,
  ItineraryPlannerSkeleton,
} from "@/components/itinerary-loading";
import { LoadingStatus, Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  const trip = useSearchParams().get("trip");
  const section = usePathname()?.split("/")[2];
  if (trip || (section && section !== "new" && section !== "explore"))
    return <ItineraryPlannerSkeleton />;
  if (section === "explore") return <DestinationSkeleton />;
  if (section === "new")
    return <LoadingStatus label="Opening the trip form…" />;
  return (
    <section className="itinerary-library">
      <ItineraryLibraryHeading
        action={<Skeleton className="skeleton-add-itinerary" />}
      />
      <div className="itinerary-library__results-head">
        <LoadingStatus label="Loading your itineraries…" />
      </div>
      <div className="itinerary-library__results" aria-busy="true">
        <ItineraryLibrarySkeleton />
      </div>
    </section>
  );
}
