import { LoadingStatus, Skeleton } from "./ui/skeleton";
import { SavedPlacesHeading, SavedPlacesSkeleton } from "./saved-places-layout";

export function HomeLoadingStatus() {
  return (
    <div className="home-route-loading__content">
      <LoadingStatus label="Opening Unlock Paradise…" />
    </div>
  );
}

export function PlaceLoading({
  journey,
}: {
  journey?: { stops: number[]; summary?: boolean; note?: boolean };
} = {}) {
  return (
    <main
      id="upd-main"
      className="upd-main route-loading"
      data-loading-layout="place"
      aria-busy="true"
    >
      <div className="upd-container">
        <span className="sr-only" role="status">
          Loading destination…
        </span>
        <article className="place-single" aria-hidden="true">
          <span className="upd-place-return">
            <Skeleton />
          </span>
          <div className="place-eyebrow">
            <Skeleton />
          </div>
          <div className="place-title">
            <Skeleton />
          </div>
          <div className="upd-place__actions">
            <span className="upd-action">
              <Skeleton className="upd-action__icon" />
              <Skeleton className="place-loading-action-label" />
            </span>
            <span className="upd-action">
              <Skeleton className="place-loading-action-label place-loading-action-label--itinerary" />
            </span>
            <span className="upd-action upd-action--share">
              <Skeleton className="upd-action__icon" />
            </span>
          </div>
          <div className="upd-place-details">
            {[0, 2, 2, 3].map((pillCount, index) => (
              <div className="upd-place-card" key={index}>
                <Skeleton className="upd-place-card__icon" />
                <span className="upd-place-card__label">
                  <Skeleton />
                </span>
                {pillCount ? (
                  <div className="upd-place-card__pills">
                    {Array.from({ length: pillCount }, (_, pill) => (
                      <Skeleton className="upd-asset-pill" key={pill} />
                    ))}
                  </div>
                ) : (
                  <Skeleton className="upd-place-card__value" />
                )}
              </div>
            ))}
          </div>
          {journey && (
            <section className="p2-journey place-loading-journey">
              <h2>
                <Skeleton />
              </h2>
              <ol>
                {journey.stops.map((lines, index) => (
                  <li key={index}>
                    <span className="p2-journey-dot" />
                    <div>
                      <strong>
                        <Skeleton className="skeleton-short" />
                      </strong>
                      {Array.from({ length: lines }, (_, line) => (
                        <p key={line}>
                          <Skeleton />
                        </p>
                      ))}
                    </div>
                  </li>
                ))}
              </ol>
              {journey.summary && (
                <p>
                  <Skeleton />
                </p>
              )}
              {journey.note && (
                <p className="p2-travel-note">
                  <Skeleton />
                </p>
              )}
            </section>
          )}
          <section className="place-section">
            <h2>
              <Skeleton className="place-loading-section-label" />
            </h2>
            <div className="upd-gallery upd-gallery--inline">
              <div className="upd-gallery__main swiper">
                <div className="swiper-slide">
                  <Skeleton className="skeleton-fill" />
                </div>
                <Skeleton className="upd-gallery__arrow upd-gallery__arrow--prev" />
                <Skeleton className="upd-gallery__arrow upd-gallery__arrow--next" />
              </div>
              <div className="upd-gallery__thumbs">
                <div className="swiper-wrapper">
                  {Array.from({ length: 4 }, (_, index) => (
                    <div className="swiper-slide" key={index}>
                      <Skeleton className="skeleton-fill" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
          <section className="place-section">
            <h2>
              <Skeleton className="place-loading-section-label" />
            </h2>
            <div className="place-map-embed">
              <Skeleton className="skeleton-fill" />
            </div>
          </section>
          <section className="upd-reviews-section">
            <h2 className="upd-reviews-section__title">
              <Skeleton className="place-loading-section-label" />
            </h2>
            <div className="upd-reviews-empty">
              <Skeleton />
            </div>
          </section>
        </article>
      </div>
    </main>
  );
}

export function ArchiveLoading({
  showBanner = true,
}: {
  showBanner?: boolean;
}) {
  return (
    <div className="upd-feed" data-loading-layout="archive" aria-busy="true">
      {showBanner && (
        <div
          className="upd-feed__header upd-feed__header--hero route-loading-banner"
          aria-hidden="true"
        >
          <Skeleton className="route-loading-kicker" />
          <Skeleton className="route-loading-title" />
        </div>
      )}
      <span className="sr-only" role="status">
        Loading destinations…
      </span>
      <div aria-hidden="true">
        <div className="upd-toolbar archive-loading-toolbar">
          <div className="upd-toolbar__row upd-toolbar__row--controls">
            <div className="upd-toolbar__group upd-toolbar__group--sort">
              <Skeleton className="upd-toolbar__eyebrow" />
              <div className="upd-sortgroup">
                <Skeleton className="upd-select" />
                <Skeleton className="upd-dir" />
                <Skeleton className="upd-reset--mobile" />
              </div>
            </div>
            <span className="upd-advanced-toggle">
              <Skeleton />
            </span>
            <div className="upd-toolbar__advanced">
              <div className="upd-toolbar__advanced-inner">
                {["search", "access", "slider", "assets"].map((group) => (
                  <div
                    className={`upd-toolbar__group upd-toolbar__group--${group}`}
                    key={group}
                  >
                    <Skeleton className="upd-toolbar__eyebrow" />
                    {group === "access" || group === "assets" ? (
                      <div className="archive-loading-control archive-loading-segments">
                        {Array.from(
                          { length: group === "access" ? 5 : 4 },
                          (_, index) => (
                            <Skeleton key={index} />
                          ),
                        )}
                      </div>
                    ) : (
                      <Skeleton className="archive-loading-control" />
                    )}
                  </div>
                ))}
                <div className="upd-toolbar__group upd-toolbar__group--vip">
                  <Skeleton className="archive-loading-control" />
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="archive-loading-count">
          <Skeleton />
        </div>
        <div className="upd-grid">
          {Array.from({ length: 6 }, (_, index) => (
            <div className="upd-card archive-loading-card" key={index}>
              <div className="upd-card__photo">
                <Skeleton className="skeleton-fill" />
              </div>
              <div className="upd-card__save">
                <Skeleton className="upd-action upd-action--icon" />
                <Skeleton className="p2-card-plan" />
              </div>
              <div className="upd-card__body">
                <div className="upd-card__title">
                  <Skeleton />
                </div>
                <div className="upd-card__stats">
                  <div className="upd-card__stat">
                    <Skeleton className="upd-card__label" />
                    <Skeleton className="upd-card__value" />
                  </div>
                  <div className="upd-card__stat">
                    <Skeleton className="upd-card__label" />
                    <div className="upd-card__modes">
                      <Skeleton />
                      <Skeleton />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AreaNavigationLoading() {
  return (
    <div
      className="area-navigation area-navigation--loading"
      aria-hidden="true"
    >
      <div className="upd-feed__header upd-feed__header--hero route-loading-banner">
        <Skeleton className="route-loading-kicker" />
        <Skeleton className="route-loading-title" />
      </div>
      <span className="area-navigation__back">
        <Skeleton />
      </span>
      <div className="area-navigation__categories area-navigation__categories--loading">
        {[
          "short",
          "medium",
          "short",
          "long",
          "long",
          "medium",
          "short",
          "short",
        ].map((width, index) => (
          <Skeleton
            key={index}
            className={`area-loading-pill area-loading-pill--${width}`}
          />
        ))}
      </div>
    </div>
  );
}

export function AccountFormLoading({ route }: { route: string }) {
  const complete = route === "complete-account";
  const register = route === "join";
  const signIn = route === "login";
  const fields = complete ? 0 : register ? 3 : signIn ? 2 : 1;
  if (route === "reset-password")
    return (
      <main
        id="upd-main"
        className="upd-main route-loading"
        data-loading-layout="auth"
        aria-busy="true"
      >
        <span className="sr-only" role="status">
          Opening password reset…
        </span>
        <div className="upd-container" aria-hidden="true">
          <div className="upd-primary">
            <div className="upd-auth-card">
              <div className="upd-auth-head">
                <h2 className="upd-auth-head__title">
                  <Skeleton />
                </h2>
              </div>
              <div className="upd-auth-form">
                <div className="upd-auth-field">
                  <Skeleton className="skeleton-short" />
                  <Skeleton className="auth-loading-input" />
                </div>
                <Skeleton className="auth-loading-submit" />
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  return (
    <main
      id="upd-main"
      className="p2-auth-page route-loading"
      data-loading-layout="auth"
      aria-busy="true"
    >
      <div className="p2-auth-card">
        <span className="sr-only" role="status">
          Opening account form…
        </span>
        <div className="p2-auth-brand" aria-hidden="true">
          <Skeleton className="auth-loading-logo" />
          <Skeleton />
        </div>
        <h1 aria-hidden="true">
          <Skeleton />
        </h1>
        <p className="p2-muted" aria-hidden="true">
          <Skeleton />
        </p>
        <div className="p2-auth-form auth-loading-form" aria-hidden="true">
          {Array.from({ length: fields }, (_, index) => (
            <div className="auth-loading-field" key={index}>
              <Skeleton className="skeleton-short" />
              <Skeleton className="auth-loading-input" />
              {register && index === 1 && <Skeleton />}
            </div>
          ))}
          {(complete || register || signIn) && (
            <div className={signIn ? "p2-auth-forgot" : "p2-auth-consent"}>
              <Skeleton />
            </div>
          )}
          <Skeleton className="auth-loading-submit" />
        </div>
        {(register || signIn) && (
          <div className="p2-google-auth" aria-hidden="true">
            <div className="p2-auth-divider">
              <Skeleton />
            </div>
            <Skeleton className="auth-loading-submit" />
          </div>
        )}
        <div className="p2-auth-alt" aria-hidden="true">
          <Skeleton className={complete ? "auth-loading-submit" : undefined} />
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
          <span className="sr-only" role="status">
            {label}
          </span>
          <div className="route-loading-article" aria-hidden="true">
            <header className="upd-legal__masthead">
              <p className="upd-legal__eyebrow">
                <Skeleton className="skeleton-short" />
              </p>
              <h1 className="upd-legal__title">
                <Skeleton className="route-loading-title" />
              </h1>
              <p className="upd-legal__updated">
                <Skeleton className="skeleton-short" />
              </p>
            </header>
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

export function ShopSectionLoading({ product }: { product: boolean }) {
  return (
    <div data-loading-layout={product ? "product" : "shop"} aria-busy="true">
      <span role="status" className="sr-only">
        {product ? "Loading product…" : "Loading the shop…"}
      </span>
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
            <div>
              <h1>
                <Skeleton className="merch-loading-headline" />
                <br />
                <Skeleton className="merch-loading-headline merch-loading-headline--short" />
              </h1>
              <p>
                <Skeleton />
                <br />
                <Skeleton className="skeleton-short" />
              </p>
              <Skeleton className="page-skeleton-button" />
            </div>
            <figure>
              <Skeleton className="merch-loading-cover" />
              <figcaption>
                <Skeleton />
              </figcaption>
            </figure>
          </section>
          <div className="p2-collection-head">
            <p className="p2-muted">
              <Skeleton />
            </p>
          </div>
          <div className="merch-filters">
            {["brand", "category"].map((field) => (
              <div className="page-skeleton-stack" key={field}>
                <Skeleton className="skeleton-short" />
                <Skeleton className="auth-loading-input" />
              </div>
            ))}
          </div>
          <p className="p2-muted">
            <Skeleton className="skeleton-short" />
          </p>
          <div className="merch-collection-heading">
            <Skeleton />
            <Skeleton className="skeleton-short" />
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
  );
}
