import { TravelLoading } from "@/components/ui/travel-loading";

export default function Loading() {
  return (
    <main className="upd-main" id="upd-main">
      <div className="p2-shell">
        <TravelLoading label="Opening your profile…" layout="profile" />
      </div>
    </main>
  );
}
