import { LoadingStatus } from "./skeleton";

export function DestinationSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="p2-destination-loading">
      <p className="planner-browser-count">
        <LoadingStatus label="Loading destinations…" />
      </p>
      <div className="planner-destination-grid upd-grid" aria-hidden="true">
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
