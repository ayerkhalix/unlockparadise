"use client";

import { usePathname } from "next/navigation";
import { CartLoading } from "@/components/page-skeletons";
import { ShopSectionLoading } from "@/components/route-loading-layouts";
import { Skeleton } from "@/components/ui/skeleton";

export function MerchPageLoading() {
  return (
    <main id="upd-main" className="upd-main page-skeleton">
      <div className="p2-shell p2-merch">
        <div className="p2-merch-nav" aria-hidden="true">
          <div className="page-skeleton-merch-crumb">
            <Skeleton />
          </div>
        </div>
        <Loading />
      </div>
    </main>
  );
}

export default function Loading() {
  const section = usePathname().split("/")[2];
  if (section === "cart" || section === "checkout")
    return (
      <div data-loading-layout={section} aria-busy="true">
        <span role="status" className="sr-only">
          Loading merchandise…
        </span>
        <div aria-hidden="true">
          <CartLoading checkout={section === "checkout"} />
        </div>
      </div>
    );
  return <ShopSectionLoading product={section === "products"} />;
}
