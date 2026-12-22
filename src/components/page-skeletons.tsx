import type { ReactNode } from "react";
import download from "./android-download.module.css";
import { Skeleton } from "./ui/skeleton";

export function PageSkeleton({
  name,
  children,
  className = "",
}: {
  name: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <main
      id="upd-main"
      className={`upd-main page-skeleton ${className}`}
      data-loading-layout={name}
      aria-busy="true"
    >
      <span role="status" className="sr-only">
        Loading page…
      </span>
      <div aria-hidden="true">{children}</div>
    </main>
  );
}

export function LoadingFields({
  count,
  message = false,
}: {
  count: number;
  message?: boolean;
}) {
  return (
    <div className="page-skeleton-fields">
      {Array.from({ length: count }, (_, index) => (
        <div key={index}>
          <Skeleton className="skeleton-short" />
          <Skeleton className="auth-loading-input" />
        </div>
      ))}
      {message && (
        <div className="page-skeleton-fields__message">
          <Skeleton className="skeleton-short" />
          <Skeleton className="page-skeleton-message" />
        </div>
      )}
      <Skeleton className="auth-loading-submit" />
    </div>
  );
}

function Heading() {
  return (
    <div className="page-skeleton-heading">
      <Skeleton className="route-loading-title" />
      <Skeleton />
    </div>
  );
}

export function AboutLoading() {
  return (
    <PageSkeleton name="about">
      <div className="upd-container">
        <article className="upd-about">
          <div className="upd-about__hero page-skeleton-about">
            <Skeleton className="skeleton-fill" />
            <Heading />
          </div>
          <div className="p2-shell page-skeleton-stack">
            <Heading />
            <Skeleton />
            <Skeleton />
            <Skeleton />
          </div>
        </article>
      </div>
    </PageSkeleton>
  );
}

export function ContactLoading() {
  return (
    <PageSkeleton name="contact">
      <div className="upd-container">
        <div className="upd-soon">
          <div className="upd-soon__inner">
            <Heading />
            <LoadingFields count={2} message />
          </div>
        </div>
      </div>
    </PageSkeleton>
  );
}

export function MembershipLoading({
  checkout = false,
}: {
  checkout?: boolean;
}) {
  if (checkout)
    return (
      <PageSkeleton name="checkout" className="p3-checkout-page">
        <div className="upd-container p3-checkout-layout">
          <header className="p3-checkout-intro">
            <Skeleton className="skeleton-short" />
            <Heading />
          </header>
          <div className="p3-checkout-panel page-skeleton-stack">
            <Heading />
            <Skeleton className="auth-loading-input" />
            <Skeleton className="auth-loading-submit" />
          </div>
          <div className="p3-checkout-benefits page-skeleton-stack">
            <Heading />
            <Skeleton />
            <Skeleton />
            <Skeleton />
          </div>
        </div>
      </PageSkeleton>
    );
  return (
    <PageSkeleton name="membership">
      <div className="upd-container">
        <section className="upd-membership">
          <div className="upd-membership__hero page-skeleton-stack">
            <Skeleton className="skeleton-short" />
            <Heading />
            <Skeleton className="page-skeleton-button" />
          </div>
          <section className="upd-membership__plans">
            <Heading />
            <div className="page-skeleton-comparison">
              {Array.from({ length: 32 }, (_, index) => (
                <div key={index}>
                  <Skeleton />
                </div>
              ))}
            </div>
          </section>
        </section>
      </div>
    </PageSkeleton>
  );
}

export function AccessLoading({ name = "access" }: { name?: string }) {
  return (
    <PageSkeleton name={name}>
      <div className="p2-shell">
        <div className="member-lock member-lock--feature page-skeleton-stack">
          <Skeleton className="page-skeleton-emblem" />
          <Heading />
          <Skeleton className="page-skeleton-button" />
        </div>
      </div>
    </PageSkeleton>
  );
}

export function DownloadLoading() {
  return (
    <PageSkeleton name="download">
      <div className="p2-shell">
        <div className={download.section}>
          <div className={download.content}>
            <Heading />
            <div className={download.stores}>
              <Skeleton className="page-skeleton-button" />
              <Skeleton className="page-skeleton-button" />
            </div>
            <div className={download.apk}>
              <Skeleton className="page-skeleton-button" />
              <p>
                <Skeleton />
              </p>
            </div>
          </div>
          <div className={download.preview}>
            <Skeleton className="page-skeleton-phone" />
          </div>
        </div>
      </div>
    </PageSkeleton>
  );
}

export function TravelerLoading() {
  return (
    <PageSkeleton name="traveler" className="td-page">
      <div className="td-discovery">
        <div className="td-discovery__body page-skeleton-stack">
          <div className="td-progress">
            <Skeleton />
          </div>
          <Heading />
          <div className="td-choices td-choices--interests">
            {Array.from({ length: 6 }, (_, index) => (
              <div className="td-choice" key={index}>
                <Skeleton />
              </div>
            ))}
          </div>
          <Skeleton className="page-skeleton-button" />
        </div>
        <div className="td-discovery__photo">
          <Skeleton className="skeleton-fill" />
        </div>
      </div>
    </PageSkeleton>
  );
}

export function CartLoading({ checkout = false }: { checkout?: boolean }) {
  return checkout ? (
    <div className="p2-narrow p2-empty page-skeleton-stack">
      <Skeleton className="skeleton-short" />
      <Heading />
      <Skeleton />
      <Skeleton className="page-skeleton-button" />
    </div>
  ) : (
    <>
      <div className="p2-section-head">
        <Heading />
      </div>
      <CartItemsLoading />
    </>
  );
}

export function CartItemsLoading() {
  return (
    <div className="p2-cart-layout" aria-hidden="true">
      <div>
        {[0, 1].map((index) => (
          <div key={index} className="p2-cart-item">
            <Skeleton className="page-skeleton-cart-photo" />
            <div className="page-skeleton-stack">
              <Skeleton />
              <Skeleton className="skeleton-short" />
              <Skeleton className="page-skeleton-button" />
            </div>
          </div>
        ))}
      </div>
      <div className="p2-cart-summary page-skeleton-stack">
        <Heading />
        <Skeleton />
        <Skeleton className="auth-loading-submit" />
      </div>
    </div>
  );
}

export function AdminLoading({ mfa = false }: { mfa?: boolean }) {
  if (mfa)
    return (
      <PageSkeleton name="admin-verification" className="upd-admin studio-auth">
        <div className="upd-container studio-auth-content">
          <Heading />
          <LoadingFields count={1} />
        </div>
      </PageSkeleton>
    );
  return (
    <PageSkeleton name="admin" className="upd-admin">
      <div className="upd-container">
        <div className="studio studio--catalog">
          <aside className="studio-sidebar page-skeleton-admin-sidebar">
            <Skeleton className="route-loading-title" />
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} />
            ))}
          </aside>
          <div className="studio-main">
            <div className="studio-topbar">
              <Skeleton />
              <Skeleton className="skeleton-short" />
            </div>
            <div className="studio-content">
              <Heading />
              <div className="page-skeleton-admin-summary">
                {[0, 1, 2].map((index) => (
                  <div className="page-skeleton-stack" key={index}>
                    <Skeleton />
                    <Skeleton className="skeleton-short" />
                  </div>
                ))}
              </div>
              <div className="page-skeleton-admin-rows">
                {Array.from({ length: 5 }, (_, index) => (
                  <div key={index}>
                    <Skeleton />
                    <Skeleton />
                    <Skeleton className="skeleton-short" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </PageSkeleton>
  );
}
