"use client";

import { usePathname } from "next/navigation";
import {
  AccountFormLoading,
  ArchiveLoading,
  ArticleLoading,
  PortfolioLoading,
} from "@/components/route-loading-layouts";
import {
  AccessLoading,
  CheckoutLoading,
  ContactLoading,
} from "@/components/page-skeletons";

export default function Loading() {
  const route = usePathname().split("/")[1];
  if (route === "place_category")
    return (
      <main className="upd-main" id="upd-main">
        <div className="upd-container">
          <ArchiveLoading />
        </div>
      </main>
    );
  if (route === "portfolio") return <PortfolioLoading />;
  if (route === "checkout") return <CheckoutLoading />;
  if (route === "form") return <ContactLoading />;
  if (route === "explorer-plus" || route === "get-paid")
    return <AccessLoading name={route} />;
  if (["login", "join", "forgot-password", "reset-password"].includes(route))
    return <AccountFormLoading route={route} />;
  return <ArticleLoading label="Loading page…" />;
}
