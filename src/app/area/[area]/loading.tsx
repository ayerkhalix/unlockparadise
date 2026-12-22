import { ArchiveLoading } from "@/components/route-loading-layouts";

export default function Loading() {
  return (
    <main className="upd-main" id="upd-main">
      <div className="upd-container">
        <ArchiveLoading showBanner={false} />
      </div>
    </main>
  );
}
