import { AreaNavigation } from "@/components/area-navigation";
import { backendConfigured } from "@/lib/supabase/config";
import { areaMenu } from "./area-menu";

export default async function AreaLayout({
  children,
  params,
}: LayoutProps<"/area/[area]">) {
  if (!backendConfigured()) return children;
  const menu = await areaMenu((await params).area);
  return (
    <>
      <AreaNavigation {...menu} />
      {children}
    </>
  );
}
