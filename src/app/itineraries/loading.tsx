"use client";
import { useSearchParams } from "next/navigation";
import {
  ItineraryLibraryHeading,
  ItineraryLibrarySkeleton,
  ItineraryPlannerSkeleton,
} from "@/components/itinerary-loading";
import { LoadingStatus, Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  const trip = useSearchParams().get("trip");
  if (trip) return <ItineraryPlannerSkeleton />;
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
