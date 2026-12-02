import { Suspense } from "react";
import { upgradeHref } from "@/lib/membership-navigation";
import { ProfileRail } from "./profile-rail";
import { ProfileRecommendations } from "./profile-recommendations";
import { TravelLoading } from "./ui/travel-loading";
import { ContentImage } from "@/components/ui/content-image";
import { redirect } from "next/navigation";
import { currentSession } from "@/lib/auth/session";
import { databaseError } from "@/lib/http";
import { card } from "@/lib/repositories/render";
import type { PlaceSummary } from "@/lib/repositories/places";
import { OriginalMarkup } from "./original-markup";
import { ProfileEditor } from "./profile-editor";
import { Icon } from "./icon";
import { ValidatedForm } from "./ui/validated-form";
import { PasswordField } from "./ui/password-field";
import { travelPreferences } from "@/lib/repositories/traveler";
import { FeatureLock } from "./feature-lock";
import { TravelerBadgePrivacy } from "./traveler-badge-privacy";
import { TravelerIdentity } from "./traveler-identity";
import { SavedPlacesPage } from "./bucketlist";

export async function MemberPage({ kind }: { kind: string }) {
  const current = await currentSession();
  if (!current) {
    if (kind === "account") redirect("/login/");
    return (
      <main id="upd-main" className="upd-main">
        <div className="p2-shell">
          <FeatureLock
            feature={kind === "portfolio" ? "Portfolio" : "Bucketlist"}
          />
        </div>
      </main>
    );
  }
  if (kind !== "account")
    return (
      <main id="upd-main" className="upd-main">
        <div className="p2-shell">
          {current.premium ? (
            <SavedPlacesPage
              key={kind}
              kind={kind === "portfolio" ? "portfolio" : "bucketlist"}
            />
          ) : (
            <FeatureLock
              feature={kind === "portfolio" ? "Portfolio" : "Bucketlist"}
            />
          )}
        </div>
      </main>
    );
  const [profile, records, subscriptions, preferences] = await Promise.all([
    current.db
      .from("profiles")
      .select(
        "display_name,created_at,profile_media(media!profile_media_media_id_fkey(id,status))",
      )
      .eq("id", current.user.id)
      .single(),
    current.premium
      ? current.db
          .from("member_places")
          .select(
            "saved_at,visited_at,places(id,legacy_id,slug,title,vip_content,travel_minutes,accessibility,assets,published_at,featured,feature_order,place_details(hike_minutes,transport_minutes),place_areas(areas(id,slug,name)),place_categories(categories(id,slug,name)),place_media(kind,position,focal_x,focal_y,media(id,status,alt)))",
          )
          .eq("user_id", current.user.id)
          .order("visited_at", { ascending: false, nullsFirst: false })
          .limit(500)
      : Promise.resolve({ data: [], error: null }),
    current.db
      .from("subscriptions")
      .select("status,kind,paid_through")
      .eq("user_id", current.user.id)
      .order("created_at", { ascending: false }),
    travelPreferences(current.db, current.user.id),
  ]);
  databaseError(profile.error);
  databaseError(records.error);
  databaseError(subscriptions.error);
  const entries = current.premium
    ? (records.data || []).filter((e) => e.places)
    : [];
  const saved = entries
    .filter((e) => e.saved_at)
    .sort((a, b) => Date.parse(b.saved_at) - Date.parse(a.saved_at));
  const visited = entries
    .filter((e) => e.visited_at)
    .sort((a, b) => Date.parse(b.visited_at) - Date.parse(a.visited_at));
  const render = (rows: typeof entries) =>
    rows
      .map((row) => {
        const p = row.places as unknown as PlaceSummary;
        return card(
          {
            ...p,
            saved: Boolean(row.saved_at),
            visited: Boolean(row.visited_at),
          },
          "explorer-plus",
          "account-preview",
        );
      })
      .join("");
  const data = profile.data;
  if (!data) throw new Error("Profile data unavailable.");
  const profileMedia = data.profile_media as unknown as {
    media: { id: string; status: string } | null;
  } | null;
  const photo = profileMedia?.media;
  const active = subscriptions.data?.find(
    (s) => s.status === "active" || s.status === "cancelled",
  );
  return (
    <main className="upd-main p2-account-page" id="upd-main">
      <div className="upd-container">
        <div className="upd-member-page">
          <div className="upd-profile upd-profile--plain">
            <header className="upd-profile__id">
              <div className="profile-avatar-stack">
                <div className="profile-avatar-static">
                  {photo?.status === "ready" ? (
                    <ContentImage
                      sizes="96px"
                      src={`/api/media/${photo.id}/`}
                      alt="Your profile"
                      width={96}
                      height={96}
                    />
                  ) : (
                    <Icon name="Person" size={48} />
                  )}
                </div>
                <span
                  className={`membership-label membership-label--${current.premium ? "plus" : "explorer"}`}
                >
                  {current.premium ? "Explorer+" : "Explorer"}
                </span>
              </div>
              <div className="profile-identity-block">
                <h1 className="upd-profile__name">{data.display_name}</h1>
                <TravelerIdentity preferences={preferences} />
              </div>
              <p className="upd-profile__meta">
                <span>
                  Member since{" "}
                  {new Date(data.created_at).toLocaleDateString("en-PH", {
                    month: "long",
                    year: "numeric",
                    timeZone: "Asia/Manila",
                  })}
                </span>
              </p>
              <div className="profile-header-actions">
                <ProfileEditor
                  name={data.display_name}
                  photoId={photo?.status === "ready" ? photo.id : undefined}
                  preferences={preferences}
                />
                <a className="p2-button p3-profile-plan" href="/itineraries/">
                  My itineraries
                </a>
              </div>
            </header>
            <div className="p3-profile-workspace">
              <div className="p3-profile-content">
                <ul className="upd-stats">
                  <li>
                    <strong>{saved.length}</strong> Bucketlisted
                  </li>
                  <li>
                    <strong>{visited.length}</strong> In Portfolio
                  </li>
                </ul>
                <Suspense
                  fallback={
                    <section
                      className="profile-recommendations"
                      aria-label="For your next adventure"
                    >
                      <h2>For your next adventure</h2>
                      <TravelLoading label="Finding destinations…" count={1} />
                    </section>
                  }
                >
                  <ProfileRecommendations
                    db={current.db}
                    premium={current.premium}
                    selectedInterests={preferences?.interests ?? []}
                  />
                </Suspense>

                <>
                  {[
                    {
                      title: "My Bucketlist",
                      href: "/bucketlist/",
                      rows: saved,
                    },
                    {
                      title: "My Portfolio",
                      href: "/portfolio/",
                      rows: visited,
                    },
                  ].map((section) => (
                    <section
                      className="upd-profile__section"
                      key={section.href}
                    >
                      <div className="upd-profile__sectionhead">
                        <h2>{section.title}</h2>
                        <a href={section.href}>
                          View all ({section.rows.length}) ›
                        </a>
                      </div>
                      {section.rows.length ? (
                        <ProfileRail label={section.title}>
                          <OriginalMarkup
                            html={`<div class="upd-rail">${render(section.rows.slice(0, 6))}</div>`}
                          />
                        </ProfileRail>
                      ) : (
                        <div className="upd-bucketlist-empty">
                          <p>
                            {current.premium
                              ? section.title === "My Portfolio"
                                ? "Unlock destinations to build up your portfolio"
                                : "Your bucketlist is empty — start exploring Palawan."
                              : section.title === "My Portfolio"
                                ? "Keep the destinations you’ve visited in your travel portfolio."
                                : "Keep the places you want to explore together."}
                          </p>
                          <a
                            className="upd-btn upd-btn--primary"
                            href={
                              current.premium
                                ? section.href === "/portfolio/"
                                  ? "/#palawan-map"
                                  : "/"
                                : section.href
                            }
                          >
                            {current.premium
                              ? "Start unlocking"
                              : section.title === "My Portfolio"
                                ? "View portfolio"
                                : "View bucketlist"}
                          </a>
                        </div>
                      )}
                    </section>
                  ))}
                </>
                <aside
                  className="p3-profile-sidebar"
                  aria-label="Your explorer profile"
                >
                  <section className="p3-profile-membership">
                    <h2>Your membership</h2>
                    <strong
                      className={`membership-text membership-text--${current.premium ? "plus" : "explorer"}`}
                    >
                      {current.premium ? "Explorer+" : "Explorer"}
                    </strong>
                    <p>
                      {current.premium
                        ? active?.paid_through
                          ? `Active until ${new Date(active.paid_through).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Manila" })}`
                          : "Your destinations are unlocked."
                        : "Your free Palawan explorer account."}
                    </p>
                    <a
                      href={
                        current.premium
                          ? "/membership/"
                          : upgradeHref("explorer", "/account/")
                      }
                    >
                      {current.premium
                        ? "Membership details"
                        : "Explore Explorer+"}
                    </a>
                    <a
                      className="profile-account-settings-link"
                      href="#account-settings"
                    >
                      Account settings
                    </a>
                  </section>
                </aside>
                <section
                  className="upd-profile__section upd-profile__section--settings"
                  id="account-settings"
                >
                  <div className="upd-profile__sectionhead">
                    <h2>Settings</h2>
                  </div>
                  <div className="upd-profile__settings">
                    {preferences?.status === "completed" && (
                      <details className="upd-profile__row">
                        <summary>
                          <span className="upd-profile__rowlabel">Privacy</span>
                          <span className="upd-profile__rowval">
                            Traveler identity visibility
                          </span>
                        </summary>
                        <div className="upd-profile__rowbody">
                          <TravelerBadgePrivacy
                            key={preferences.version}
                            initial={preferences}
                          />
                        </div>
                      </details>
                    )}
                    <details className="upd-profile__row">
                      <summary>
                        <span className="upd-profile__rowlabel">Password</span>
                        <span className="upd-profile__rowval">
                          Change password
                        </span>
                      </summary>
                      <div className="upd-profile__rowbody">
                        <ValidatedForm
                          className="upd-auth-form"
                          data-endpoint="/api/auth/password/"
                          method="post"
                          action="/api/auth/password/"
                        >
                          <label
                            className="upd-auth-field"
                            htmlFor="profile-current-password"
                          >
                            Current password
                            <PasswordField
                              id="profile-current-password"
                              name="current_password"
                              autoComplete="current-password"
                              required
                            />
                          </label>
                          <label
                            className="upd-auth-field"
                            htmlFor="profile-new-password"
                          >
                            New password
                            <PasswordField
                              id="profile-new-password"
                              name="password"
                              minLength={8}
                              maxLength={200}
                              autoComplete="new-password"
                              required
                            />
                          </label>
                          <button
                            className="upd-btn upd-btn--primary"
                            type="submit"
                          >
                            Change password
                          </button>
                          <span role="status" />
                        </ValidatedForm>
                      </div>
                    </details>
                    <details className="upd-profile__row">
                      <summary>
                        <span className="upd-profile__rowlabel">
                          Membership
                        </span>
                        <span
                          className={`upd-profile__rowval membership-text membership-text--${current.premium ? "plus" : "explorer"}`}
                        >
                          {current.premium ? "Explorer+" : "Explorer"}
                        </span>
                      </summary>
                      <div className="upd-profile__rowbody">
                        {active?.paid_through ? (
                          <p>
                            Until{" "}
                            {new Date(active.paid_through).toLocaleDateString(
                              "en-PH",
                              { timeZone: "Asia/Manila" },
                            )}
                            . Paid once, no automatic charges.
                          </p>
                        ) : (
                          <p>
                            {current.premium
                              ? "Your Explorer+ membership has no billing attached."
                              : "Your Explorer account is free."}
                          </p>
                        )}
                        <a
                          className="upd-btn upd-btn--vip"
                          href={
                            current.premium
                              ? "/checkout/"
                              : upgradeHref("explorer", "/account/")
                          }
                        >
                          {current.premium ? "Renew" : "Get Explorer+"}
                        </a>
                      </div>
                    </details>
                  </div>
                </section>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
