import { ArchiveLoading } from "@/components/route-loading-layouts";
/* eslint-disable @next/next/no-css-tags -- Preserve the audited theme's stylesheet cascade without reordering it at build time. */
import type { Metadata } from "next";
import "./globals.css";
import "mapbox-gl/dist/mapbox-gl.css";
import { fragment, originalStylesheets } from "@/lib/content";
import { OriginalMarkup } from "@/components/original-markup";
import { SiteBehavior } from "@/components/site-behavior";
import { viewerTier } from "@/lib/destinations";
import { BackendForms } from "@/components/backend-forms";
import { MemberActions } from "@/components/member-actions";
import { SiteHeader } from "@/components/site-header";
import { Feedback, Tooltips } from "@/components/ui/feedback";
import { TravelCompanion } from "@/components/travel-companion";
import { currentSession } from "@/lib/auth/session";
import "./phase2.css";
import "./traveler.css";
import "./client-todo.css";
import "./mobile-app.css";
import "./member-experience.css";
import "./route-loading.css";
import { AnalyticsPreferences } from "@/components/analytics-preferences";
import { cookies } from "next/headers";
import { AdminThemeScope } from "@/components/admin-theme";
import { FlightLifecycle } from "@/components/flight-lifecycle";
import { BrowsingTrail } from "@/components/gate-navigation";
import { StaticImageRecovery } from "@/components/ui/static-image-recovery";
import { BrowseSessionProvider } from "@/components/browse-session";
import { browseRestoreBootstrap } from "@/lib/browse-restore";

export const metadata: Metadata = {
  title: { default: "Unlock Paradise", template: "%s - Unlock Paradise" },
  description: "Rent a bike, pick a spot, and unlock paradise.",
  robots: { index: false, follow: false },
  icons: { icon: "/original/wp-content/uploads/2026/07/upd-favicon-teal.png" },
};
export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const tier = await viewerTier();
  const adminTheme =
    (await cookies()).get("upd-admin-theme")?.value === "light"
      ? "light"
      : "dark";
  const current = await currentSession();
  const storageUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const storageOrigin = storageUrl ? new URL(storageUrl).origin : undefined;
  const browseScope = `${current?.user.id || "public"}:${tier}`;
  const profile = current
    ? (
        await current.db
          .from("profiles")
          .select(
            "display_name,profile_media(media!profile_media_media_id_fkey(id,status))",
          )
          .eq("id", current.user.id)
          .maybeSingle()
      ).data
    : null;
  const photo = profile?.profile_media as unknown as {
    media: { id: string; status: string };
  } | null;
  return (
    <html lang="en-US" suppressHydrationWarning>
      <head>
        {storageOrigin && (
          <link rel="preconnect" href={storageOrigin} crossOrigin="anonymous" />
        )}
        {/* This transient attribute is set before body paint and removed after restoration. */}
        <script
          dangerouslySetInnerHTML={{
            __html: browseRestoreBootstrap(browseScope),
          }}
        />
        <link
          rel="preload"
          href="/original/wp-content/themes/unlock-paradise/assets/fonts/open-sans.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/original/wp-content/themes/unlock-paradise/assets/fonts/outfit-600.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link rel="stylesheet" href="/original/vendor/swiper-bundle.min.css" />
        <link rel="stylesheet" href="/original/vendor/glightbox.min.css" />
        {originalStylesheets.map((href) => (
          <link key={href} rel="stylesheet" href={href} />
        ))}
        <link
          rel="stylesheet"
          href="/original/wp-content/plugins/sureforms/assets/css/minified/blocks/default/frontend.min.css"
        />
        <link
          rel="stylesheet"
          href="/original/wp-content/plugins/sureforms/assets/css/minified/common.min.css"
        />
        <link
          rel="stylesheet"
          href="/original/wp-content/plugins/sureforms/assets/css/minified/frontend/form.min.css"
        />
      </head>
      <body
        className={`upd-surface--navy${tier !== "public" ? " logged-in" : ""}`}
      >
        <AdminThemeScope initial={adminTheme}>
          <BrowseSessionProvider scope={browseScope}>
            <a className="upd-skip" href="#upd-main">
              Skip to content
            </a>
            <div className="upd-site">
              <SiteHeader
                tier={tier}
                name={profile?.display_name}
                photo={
                  photo?.media?.status === "ready"
                    ? `/api/media/${photo.media.id}/`
                    : undefined
                }
              />
              {children}
              <OriginalMarkup html={fragment("footer")!} />
              <AnalyticsPreferences />
            </div>
            <div className="browse-return-loading">
              <ArchiveLoading returning />
            </div>
            <SiteBehavior />
            <StaticImageRecovery />
            <BrowsingTrail />
            <BackendForms />
            <MemberActions />
            <TravelCompanion tier={tier} />
            <Feedback />
            <Tooltips />
            <FlightLifecycle />
          </BrowseSessionProvider>
        </AdminThemeScope>
      </body>
    </html>
  );
}
