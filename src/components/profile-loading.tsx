import { LoadingStatus, Skeleton } from "./ui/skeleton";

export function ProfileRecommendationSkeleton({
  personalized,
}: {
  personalized?: boolean;
}) {
  return (
    <section
      className="profile-recommendations"
      aria-label="For your next adventure"
    >
      <h2>For your next adventure</h2>
      {personalized && <p>Based on your travel interests</p>}
      <div
        className="profile-recommendation skeleton-profile-card"
        data-skeleton-card
      >
        <Skeleton className="skeleton-fill" />
        <div className="profile-recommendation__caption" aria-hidden="true">
          <Skeleton />
          <Skeleton className="skeleton-short" />
        </div>
        <div className="skeleton-profile-status">
          <LoadingStatus label="Finding destinations…" />
        </div>
      </div>
      <div className="profile-swipe-controls" aria-hidden="true">
        <Skeleton className="skeleton-square" />
        <Skeleton className="skeleton-square" />
      </div>
    </section>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="upd-member-page">
      <div className="upd-profile upd-profile--plain">
        <header className="upd-profile__id">
          <div className="profile-avatar-stack" aria-hidden="true">
            <div className="profile-avatar-static">
              <Skeleton className="skeleton-fill" />
            </div>
          </div>
          <div className="profile-identity-block">
            <h1 className="upd-profile__name">
              <LoadingStatus label="Opening your profile…" />
            </h1>
            <Skeleton />
            <Skeleton className="skeleton-short" />
          </div>
          <div className="profile-header-actions" aria-hidden="true">
            <Skeleton />
            <Skeleton />
          </div>
        </header>
        <div className="p3-profile-workspace">
          <div className="p3-profile-content">
            <ul className="upd-stats" aria-hidden="true">
              <li>
                <Skeleton />
                <Skeleton className="skeleton-short" />
              </li>
              <li>
                <Skeleton />
                <Skeleton className="skeleton-short" />
              </li>
            </ul>
            <ProfileRecommendationSkeleton personalized />
          </div>
        </div>
      </div>
    </div>
  );
}
