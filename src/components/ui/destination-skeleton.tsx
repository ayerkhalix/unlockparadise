import { LoadingCompass } from "./travel-loading";

export function DestinationSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div role="status" className="p2-destination-loading">
      <div className="travel-loading__status">
        <LoadingCompass /> Loading destinations…
      </div>
      <div className="p2-loading-count" aria-hidden="true" />
      <div className="upd-grid" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <div className="upd-card p2-card-skeleton" key={index}>
            <div className="upd-card__photo" />
            <div className="upd-card__body">
              <span />
              <span />
              <span />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
