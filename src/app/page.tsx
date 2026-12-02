import type { Metadata } from "next";
import { Suspense } from "react";
import { OriginalMarkup } from "@/components/original-markup";
import { PalawanMap } from "@/components/palawan-map";
import { backendConfigured } from "@/lib/supabase/config";
import { findPlaces } from "@/lib/repositories/places";
import { featuredMarkup, heroMarkup } from "@/lib/repositories/render";
import { mapConfiguration } from "@/lib/repositories/maps";
import { fragment } from "@/lib/content";
import { currentSession } from "@/lib/auth/session";
import { travelPreferences } from "@/lib/repositories/traveler";
import { interests } from "@/lib/traveler";
import { TravelerInvitation } from "@/components/traveler-invitation";
import { HomeMerch } from "@/components/merch/home-merch";
import { LoadingCompass } from "@/components/ui/travel-loading";
import { LoadingStatus, Skeleton } from "@/components/ui/skeleton";
import { AndroidDownload } from "@/components/android-download";
import { catalog } from "@/lib/repositories/commerce";
import { products as originalProducts } from "@/lib/merch-products";
import originalMap from "@/data/map.json";
import { upgradeHref } from "@/lib/membership-navigation";
import { HomeCategoryCounts } from "@/components/home-category-counts";

export const metadata: Metadata = { title: "Home" };
async function HomeFeatured() {
  const current = await currentSession();
  const preferences = current
    ? await travelPreferences(current.db, current.user.id)
    : null;
  const personalized =
    Boolean(current?.premium) &&
    preferences?.status === "completed" &&
    preferences.interests.length > 0;
  const places = backendConfigured()
    ? await findPlaces(
        { featured: !personalized, personalized, limit: 4 },
        current?.db,
      )
    : [];
  const explanations: Record<string, string> = {};
  if (personalized)
    for (const place of places) {
      const matching = place.place_categories.find((c) =>
        interests.some(
          (i) =>
            preferences.interests.includes(i.key) &&
            (i.categories as readonly string[]).includes(c.categories.slug),
        ),
      );
      if (matching)
        explanations[place.id] =
          `Picked for your love of ${matching.categories.name.toLowerCase()}`;
    }
  const featured = backendConfigured()
    ? featuredMarkup(places, explanations)
    : fragment("featured")!;
  return <OriginalMarkup html={featured} />;
}
async function HomeMerchPreview() {
  const merch = backendConfigured() ? await catalog() : originalProducts;
  return <HomeMerch products={merch} />;
}
async function HomeInvitation() {
  const current = await currentSession();
  const preferences = current
    ? await travelPreferences(current.db, current.user.id)
    : null;
  return current && (!preferences || preferences.status === "pending") ? (
    <TravelerInvitation version={preferences?.version} />
  ) : null;
}
async function HomeUpgrade() {
  const current = await currentSession();
  return !current?.premium ? (
    <section className="destination-invitation">
      <div>
        <h2>There’s more to discover.</h2>
        <p>
          Explore the destinations reserved for Explorer+ and find your next
          place in Palawan.
        </p>
      </div>
      <a
        className="upd-btn upd-btn--vip"
        href={upgradeHref(current ? "explorer" : "public", "/#palawan-map")}
      >
        Explore Explorer+
      </a>
    </section>
  ) : null;
}
async function HomeMap() {
  const map = backendConfigured() ? await mapConfiguration() : undefined;
  return (
    <>
      <PalawanMap data={map} />
      {map && <HomeCategoryCounts data={map} />}
    </>
  );
}
export default function HomePage() {
  return (
    <main className="upd-main" id="upd-main">
      <div className="upd-container">
        <div className="upd-home">
          <OriginalMarkup html={heroMarkup(fragment("hero")!, originalMap)} />
          <Suspense
            fallback={
              <div className="palawan-map-wrap home-map-loading" role="status">
                <div className="home-map-loading__canvas">
                  <span>
                    <LoadingCompass /> Opening the Palawan map…
                  </span>
                </div>
              </div>
            }
          >
            <HomeMap />
          </Suspense>
          <Suspense
            fallback={
              <section className="upd-featured upd-surface--sand">
                <h2 className="upd-featured-title">Featured destinations</h2>
                <div className="upd-featured-grid">
                  {[0, 1, 2, 3].map((index) => (
                    <div className="p2-featured-card" key={index}>
                      <div className="upd-fcard skeleton-featured">
                        <span className="upd-fcard-img">
                          <Skeleton className="skeleton-fill" />
                        </span>
                        <span className="upd-fcard-body" aria-hidden="true">
                          <span className="upd-fcard-area">
                            <Skeleton className="skeleton-short" />
                          </span>
                          <span className="upd-fcard-name">
                            <Skeleton />
                          </span>
                          <span className="upd-fcard-meta">
                            <Skeleton className="skeleton-short" />
                          </span>
                        </span>
                        {index === 0 && (
                          <span className="p2-sr-only">
                            <LoadingStatus label="Loading featured destinations…" />
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            }
          >
            <HomeFeatured />
          </Suspense>
          <Suspense fallback={null}>
            <HomeUpgrade />
          </Suspense>
          <Suspense
            fallback={
              <div className="home-section-loading" role="status">
                Loading merchandise…
              </div>
            }
          >
            <HomeMerchPreview />
          </Suspense>
          <AndroidDownload />
          <Suspense fallback={null}>
            <HomeInvitation />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
