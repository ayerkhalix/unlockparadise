import {
  SavedPlacesHeading,
  SavedPlacesSkeleton,
} from "@/components/saved-places-layout";

export default function Loading() {
  return (
    <main className="upd-main" id="upd-main">
      <div className="p2-shell">
        <SavedPlacesHeading kind="bucketlist" />
        <SavedPlacesSkeleton kind="bucketlist" />
      </div>
    </main>
  );
}
