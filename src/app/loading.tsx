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
  ShopLoading,
} from "@/components/route-loading-layouts";
import { LoadingStatus } from "@/components/ui/skeleton";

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
        <HomeLoadingStatus />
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
  if (articleLabels[route])
    return <ArticleLoading label={articleLabels[route]} />;
  if (route === "merch" && (!section || section === "products"))
    return <ShopLoading product={section === "products"} />;
  return (
    <main className="upd-main route-loading" id="upd-main" aria-busy="true">
      <div className="p2-shell route-loading-status">
        <LoadingStatus label="Opening your page…" />
      </div>
    </main>
  );
}
