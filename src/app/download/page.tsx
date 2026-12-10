import { AndroidDownload } from "@/components/android-download";

export const metadata = {
  title: "Get the app",
  description:
    "Get Unlock Paradise on your phone. Explore Palawan, save destinations, and plan your trip.",
};

export default function Page() {
  return (
    <main id="upd-main" className="upd-main">
      <div className="p2-shell">
        <AndroidDownload standalone />
      </div>
    </main>
  );
}
