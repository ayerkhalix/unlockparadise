"use client";

import { usePathname } from "next/navigation";
import { AdminLoading } from "@/components/page-skeletons";
import { PlaceLoading } from "@/components/route-loading-layouts";

export default function Loading() {
  const section = usePathname().split("/")[2];
  return section === "preview" ? (
    <PlaceLoading />
  ) : (
    <AdminLoading mfa={section === "mfa"} />
  );
}
