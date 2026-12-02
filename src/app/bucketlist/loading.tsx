import {
  SavedPlacesHeading,
  SavedPlacesSkeleton,
} from "@/components/saved-places-layout";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <main className="upd-main" id="upd-main">
      <div className="p2-shell">
        <SavedPlacesHeading
          kind="bucketlist"
          action={<Skeleton className="skeleton-select" />}
        />
        <SavedPlacesSkeleton kind="bucketlist" />
      </div>
    </main>
  );
}
