import type { ReactNode } from "react";
import { LoadingStatus, Skeleton } from "./ui/skeleton";
import { DestinationSkeleton } from "./ui/destination-skeleton";

export function ItineraryExploreSkeleton() {
  return (
    <div
      className="planner-browser"
      data-loading-layout="itinerary-explore"
      aria-busy="true"
    >
      <div aria-hidden="true">
        <div className="planner-browser-bar">
          <div className="page-skeleton-stack">
            <Skeleton />
            <Skeleton className="skeleton-short" />
            <Skeleton className="page-skeleton-button" />
          </div>
          <Skeleton className="page-skeleton-button" />
        </div>
        <div className="planner-category-tabs">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton className="page-skeleton-category" key={index} />
          ))}
        </div>
        <div className="planner-browser-hero">
          <div className="page-skeleton-stack">
            <Skeleton className="route-loading-title" />
            <Skeleton className="skeleton-short" />
          </div>
        </div>
        <div className="planner-reference-toolbar planner-original-filters">
          <Skeleton className="page-skeleton-button" />
          <Skeleton className="page-skeleton-button" />
        </div>
      </div>
      <DestinationSkeleton />
    </div>
  );
}

export function ItineraryLibraryHeading({ action }: { action?: ReactNode }) {
  return (
    <header className="itinerary-library__header">
      <div>
        <h1 id="itinerary-library-title">My itineraries</h1>
        <p>Organize your trips here</p>
      </div>
      {action}
    </header>
  );
}

export function ItineraryLibrarySkeleton() {
  return (
    <ul
      className="itinerary-library__grid itinerary-library__skeleton-grid"
      aria-hidden="true"
    >
      {Array.from({ length: 6 }, (_, i) => (
        <li className="itinerary-library-card" key={i} data-skeleton-card>
          <div className="itinerary-library-card__link">
            <div className="itinerary-library-card__photo">
              <Skeleton className="skeleton-fill" />
            </div>
            <div className="itinerary-library-card__body">
              <p className="itinerary-library-card__area">
                <Skeleton className="skeleton-short" />
              </p>
              <h2>
                <Skeleton />
              </h2>
              <p className="itinerary-library-card__dates">
                <Skeleton />
              </p>
              <p className="itinerary-library-card__counts">
                <Skeleton className="skeleton-short" />
              </p>
              <span className="itinerary-library-card__open">
                <Skeleton className="skeleton-short" />
              </span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ItineraryPlannerSkeleton() {
  return (
    <div className="p2-workspace">
      <div className="p2-workspace-toolbar p2-workspace-toolbar--trip">
        <a className="p2-back" href="/itineraries/">
          ‹ My itineraries
        </a>
        <span className="p2-workspace-label">Itinerary Planner</span>
      </div>
      <div className="planner-loading-status">
        <LoadingStatus label="Opening your itinerary…" />
      </div>
      <div className="planner-loading-header" aria-hidden="true">
        <Skeleton className="skeleton-short" />
        <Skeleton className="skeleton-planner-title" />
        <Skeleton />
        <div className="planner-loading-controls">
          <Skeleton />
          <Skeleton />
          <Skeleton />
        </div>
      </div>
      <div className="planner-loading-controls" aria-hidden="true">
        <Skeleton />
        <Skeleton />
        <Skeleton />
      </div>
      <div className="planner-loading-controls" aria-hidden="true">
        <Skeleton />
        <Skeleton />
      </div>
      <h2 className="p2-planner-day-heading" aria-hidden="true">
        <Skeleton className="skeleton-short" />
      </h2>
      <div className="p2-planner--focused p2-planner--plan" aria-hidden="true">
        <ol className="p2-stops">
          {[0, 1, 2].map((i) => (
            <li className="p2-stop" key={i} data-skeleton-card>
              <Skeleton className="skeleton-stop-marker" />
              <div className="p2-stop-body">
                <div className="p2-stop-heading">
                  <Skeleton className="skeleton-stop-photo" />
                  <div>
                    <Skeleton className="skeleton-short" />
                    <Skeleton />
                    <Skeleton className="skeleton-short" />
                  </div>
                </div>
                <Skeleton className="skeleton-stop-time" />
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
