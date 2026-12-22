import { LoadingStatus, Skeleton } from "./ui/skeleton";
import { SavedPlacesHeading, SavedPlacesSkeleton } from "./saved-places-layout";

export function HomeLoadingStatus({
  returning = false,
}: {
  returning?: boolean;
}) {
  return (
    <div className="home-route-loading__content">
      <LoadingStatus
        label={
          returning
            ? "Returning to the Palawan map…"
            : "Opening Unlock Paradise…"
        }
      />
    </div>
  );
}

export function PlaceLoading() {
  return (
    <main
      id="upd-main"
      className="upd-main route-loading"
      data-loading-layout="place"
      aria-busy="true"
    >
      <div className="upd-container">
        <div className="place-single">
          <LoadingStatus label="Loading destination…" />
          <div aria-hidden="true">
            <div className="place-eyebrow route-loading-kicker">
              <Skeleton />
            </div>
            <div className="place-title route-loading-title">
              <Skeleton />
            </div>
            <div className="upd-place__actions route-loading-actions">
              <Skeleton />
              <Skeleton />
              <Skeleton />
            </div>
            <div className="upd-place-details route-loading-facts">
              {Array.from({ length: 4 }, (_, index) => (
                <div className="upd-place-card" key={index}>
                  <Skeleton />
                  <Skeleton />
                  <Skeleton />
                </div>
              ))}
            </div>
            <section className="place-section route-loading-gallery">
              <Skeleton className="route-loading-section-name" />
              <div className="upd-gallery upd-gallery--inline">
                <div className="upd-gallery__main">
                  <div className="swiper-slide">
                    <Skeleton className="skeleton-fill" />
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}

export function ArchiveLoading({
  returning = false,
  showBanner = !returning,
}: {
  returning?: boolean;
  showBanner?: boolean;
}) {
  return (
    <div
      className={returning ? "upd-feed route-loading-restore" : "upd-feed"}
      data-loading-layout="archive"
      aria-busy="true"
    >
      {showBanner && (
        <div
          className="upd-feed__header upd-feed__header--hero route-loading-banner"
          aria-hidden="true"
        >
          <Skeleton className="route-loading-kicker" />
          <Skeleton className="route-loading-title" />
        </div>
      )}
      <LoadingStatus
        label={returning ? "Returning to your place…" : "Loading destinations…"}
      />
      <div aria-hidden="true">
        <div className="route-loading-filters">
          <Skeleton />
          <Skeleton />
          <Skeleton />
        </div>
        <div className="upd-grid">
          {Array.from({ length: 6 }, (_, index) => (
            <div className="upd-card p2-card-skeleton" key={index}>
              <div className="upd-card__photo">
                <Skeleton className="skeleton-fill" />
              </div>
              <div className="upd-card__body">
                <span />
                <span />
                <span />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AccountFormLoading({ route }: { route: string }) {
  const register = route === "join" || route === "complete-account";
  const signIn = route === "login";
  return (
    <main
      id="upd-main"
      className="p2-auth-page route-loading"
      data-loading-layout="auth"
      aria-busy="true"
    >
      <div className="p2-auth-card">
        <LoadingStatus
          label={
            register
              ? "Opening registration…"
              : signIn
                ? "Opening sign-in…"
                : "Opening password recovery…"
          }
        />
        <div aria-hidden="true">
          <div className="route-loading-title">
            <Skeleton />
          </div>
          <div className="p2-auth-form route-loading-inputs">
            {Array.from(
              { length: register ? 3 : signIn ? 2 : 1 },
              (_, index) => (
                <div key={index}>
                  <Skeleton className="skeleton-short" />
                  <Skeleton />
                </div>
              ),
            )}
            <Skeleton />
          </div>
        </div>
      </div>
    </main>
  );
}

export function PortfolioLoading() {
  return (
    <main
      id="upd-main"
      className="upd-main"
      data-loading-layout="portfolio"
      aria-busy="true"
    >
      <div className="p2-shell">
        <SavedPlacesHeading kind="portfolio" />
        <SavedPlacesSkeleton kind="portfolio" />
      </div>
    </main>
  );
}

export function ArticleLoading({ label }: { label: string }) {
  return (
    <main
      id="upd-main"
      className="upd-main route-loading"
      data-loading-layout="article"
      aria-busy="true"
    >
      <div className="upd-container">
        <article className="upd-legal">
          <LoadingStatus label={label} />
          <div className="route-loading-article" aria-hidden="true">
            <div className="route-loading-title">
              <Skeleton />
            </div>
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index}>
                <Skeleton className="skeleton-short" />
                <Skeleton />
                <Skeleton />
                <Skeleton />
              </div>
            ))}
          </div>
        </article>
      </div>
    </main>
  );
}

export function ShopLoading({ product }: { product: boolean }) {
  return (
    <main
      id="upd-main"
      className="upd-main route-loading"
      data-loading-layout={product ? "product" : "merch"}
      aria-busy="true"
    >
      <div className="p2-shell">
        <LoadingStatus
          label={product ? "Loading product…" : "Loading the shop…"}
        />
        {product ? (
          <div
            className="p2-product-detail route-loading-product"
            aria-hidden="true"
          >
            <Skeleton className="skeleton-fill" />
            <div className="route-loading-inputs">
              <div className="route-loading-title">
                <Skeleton />
              </div>
              <div>
                <Skeleton className="skeleton-short" />
                <Skeleton />
                <Skeleton />
              </div>
            </div>
          </div>
        ) : (
          <div aria-hidden="true">
            <section className="p2-merch-hero route-loading-banner">
              <Skeleton className="route-loading-title" />
            </section>
            <div className="route-loading-filters">
              <Skeleton />
              <Skeleton />
              <Skeleton />
            </div>
            <div className="p2-product-grid">
              {Array.from({ length: 3 }, (_, index) => (
                <div className="p2-product-card" key={index}>
                  <div className="p2-product-card__photo">
                    <Skeleton className="skeleton-fill" />
                  </div>
                  <div className="p2-product-card__info">
                    <Skeleton />
                    <Skeleton className="skeleton-short" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
