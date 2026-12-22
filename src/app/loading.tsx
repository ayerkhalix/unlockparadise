"use client";

import { usePathname } from "next/navigation";
import {
  AccountFormLoading,
  ArchiveLoading,
  AreaNavigationLoading,
  ArticleLoading,
  HomeLoadingStatus,
  PlaceLoading,
  PortfolioLoading,
  ShopSectionLoading,
} from "@/components/route-loading-layouts";
import {
  AboutLoading,
  AccessLoading,
  AdminLoading,
  CartLoading,
  ContactLoading,
  DownloadLoading,
  MembershipLoading,
  PageSkeleton,
  TravelerLoading,
} from "@/components/page-skeletons";
import {
  ItineraryExploreSkeleton,
  ItineraryLibrarySkeleton,
  ItineraryPlannerSkeleton,
} from "@/components/itinerary-loading";
import { ProfileSkeleton } from "@/components/profile-loading";
import { SavedPlacesSkeleton } from "@/components/saved-places-layout";
import { Skeleton } from "@/components/ui/skeleton";

const articleLabels: Record<string, string> = {
  "privacy-policy": "Loading the privacy policy…",
  terms: "Loading the terms of service…",
  refunds: "Loading the refund policy…",
};

export default function Loading() {
  const [, route = "", section] = usePathname()?.split("/") ?? [];
  if (!route)
    return (
      <main
        className="upd-main home-route-loading"
        id="upd-main"
        data-loading-layout="home"
        aria-busy="true"
      >
        <div className="home-route-loading__hero">
          <HomeLoadingStatus />
          <div className="home-route-loading__copy" aria-hidden="true">
            <Skeleton className="route-loading-title" />
            <Skeleton />
            <div>
              {Array.from({ length: 6 }, (_, index) => (
                <Skeleton key={index} />
              ))}
            </div>
          </div>
        </div>
      </main>
    );
  if (route === "place") return <PlaceLoading />;
  if (route === "area" || route === "place_category")
    return (
      <>
        {route === "area" && <AreaNavigationLoading />}
        <main className="upd-main route-loading" id="upd-main">
          <div className="upd-container">
            <ArchiveLoading showBanner={route !== "area"} />
          </div>
        </main>
      </>
    );
  if (route === "portfolio" || route === "visited") return <PortfolioLoading />;
  if (route === "about") return <AboutLoading />;
  if (route === "contact" || route === "form") return <ContactLoading />;
  if (route === "membership" || route === "checkout")
    return <MembershipLoading checkout={route === "checkout"} />;
  if (route === "download") return <DownloadLoading />;
  if (route === "explorer-plus" || route === "get-paid")
    return <AccessLoading name={route} />;
  if (route === "traveler-discovery") return <TravelerLoading />;
  if (route === "admin")
    return section === "preview" ? (
      <PlaceLoading />
    ) : (
      <AdminLoading mfa={section === "mfa"} />
    );
  if (route === "account")
    return (
      <PageSkeleton name="account" className="p2-account-page">
        <div className="upd-container">
          <ProfileSkeleton />
        </div>
      </PageSkeleton>
    );
  if (route === "bucketlist")
    return (
      <PageSkeleton name="bucketlist">
        <div className="p2-shell">
          <SavedPlacesSkeleton kind="bucketlist" />
        </div>
      </PageSkeleton>
    );
  if (route === "itineraries")
    return (
      <PageSkeleton name="itineraries">
        <div className="p2-shell p2-planner-shell">
          {section === "explore" ? (
            <ItineraryExploreSkeleton />
          ) : section && section !== "new" ? (
            <ItineraryPlannerSkeleton />
          ) : (
            <ItineraryLibrarySkeleton />
          )}
        </div>
      </PageSkeleton>
    );
  if (
    ["login", "join", "forgot-password", "reset-password", "auth"].includes(
      route,
    )
  )
    return (
      <AccountFormLoading
        route={route === "auth" ? "complete-account" : route}
      />
    );
  if (route === "merch")
    return (
      <PageSkeleton name={section || "merch"}>
        <div className="p2-shell p2-merch">
          <div className="p2-merch-nav">
            <Skeleton className="skeleton-short" />
            <Skeleton className="skeleton-short" />
          </div>
          {section === "cart" || section === "checkout" ? (
            <CartLoading checkout={section === "checkout"} />
          ) : (
            <ShopSectionLoading product={section === "products"} />
          )}
        </div>
      </PageSkeleton>
    );
  return <ArticleLoading label={articleLabels[route] || "Loading page…"} />;
}
