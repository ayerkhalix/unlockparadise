"use client";

import { usePathname } from "next/navigation";
import { CartLoading } from "@/components/page-skeletons";
import { ShopSectionLoading } from "@/components/route-loading-layouts";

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
