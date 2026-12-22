import { HomeLoadingStatus } from "@/components/route-loading-layouts";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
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
}
