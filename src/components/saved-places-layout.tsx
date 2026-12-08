import { LoadingStatus, Skeleton } from "./ui/skeleton";

type CollectionKind = "bucketlist" | "portfolio";

export function SavedPlacesHeading({ kind }: { kind: CollectionKind }) {
  const portfolio = kind === "portfolio";
  return (
    <>
      <div className="p2-section-head p2-saved-heading">
        <div>
          <span className="p2-eyebrow">Discover · unlock · claim</span>
          <h1>{portfolio ? "My Portfolio" : "My Bucketlist"}</h1>
          <p className="p2-muted">
            {portfolio
              ? "The Places you’ve visited, all in one place."
              : "A little inspiration for your next escape. Turn saved Places into a trip."}
          </p>
        </div>
      </div>
      <nav className="p2-tabs" aria-label="Your places">
        <a href="/bucketlist/" aria-current={!portfolio ? "page" : undefined}>
          Bucketlist
        </a>
        <a href="/portfolio/" aria-current={portfolio ? "page" : undefined}>
          Portfolio
        </a>
      </nav>
    </>
  );
}

export function SavedPlacesSkeleton({ kind }: { kind: CollectionKind }) {
  const portfolio = kind === "portfolio";
  return (
    <>
      <div
        className="p2-saved-filter-disclosure p2-saved-toolbar"
        aria-hidden="true"
        inert
      >
        <button
          className="p2-button p2-button--quiet p2-saved-filter-toggle skeleton-control"
          type="button"
        >
          Search and filters
        </button>
        {!portfolio && (
          <button
            className="p2-button p2-button--quiet bucketlist-selection-toggle skeleton-control"
            type="button"
          >
            Select
          </button>
        )}
      </div>
      <p className="p2-muted saved-places-count">
        <LoadingStatus
          label={
            portfolio ? "Loading your Portfolio…" : "Loading your Bucketlist…"
          }
        />
      </p>
      <div
        className={
          portfolio ? "p2-place-grid" : "p2-place-grid bucketlist-card-grid"
        }
        aria-hidden="true"
        inert
      >
        {Array.from({ length: 6 }, (_, index) => (
          <article
            className="p2-saved-card skeleton-saved-card"
            key={index}
            data-skeleton-card
          >
            <div
              className={
                portfolio ? "p2-image-placeholder" : "bucketlist-card-cover"
              }
            >
              <Skeleton className="skeleton-fill" />
            </div>
            <div className="p2-saved-card__body">
              <span className="p2-eyebrow">
                <Skeleton className="skeleton-short" />
              </span>
              <h3>
                <Skeleton />
              </h3>
              <p className="p2-muted">
                <Skeleton className="skeleton-short" />
              </p>
              <div className="p2-actions">
                <button
                  className="p2-button p2-button--quiet skeleton-control"
                  type="button"
                >
                  Add to Itinerary
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
