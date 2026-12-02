import { ProfileSkeleton } from "@/components/profile-loading";

export default function Loading() {
  return (
    <main className="upd-main p2-account-page" id="upd-main">
      <div className="upd-container">
        <ProfileSkeleton />
      </div>
    </main>
  );
}
