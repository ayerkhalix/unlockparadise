import { mediaAvailable } from "@/lib/media-availability";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { fragment } from "@/lib/content";
import { OriginalMarkup } from "@/components/original-markup";
import { ArchiveBehavior } from "@/components/archive-behavior";
import { currentSession } from "@/lib/auth/session";
import { safeRedirect } from "@/lib/http";
import { AuthForm } from "@/components/auth-form";
import { backendConfigured } from "@/lib/supabase/config";
import { findPlaces, taxonomy } from "@/lib/repositories/places";
import { archiveMarkup, escape } from "@/lib/repositories/render";
import { viewerTier } from "@/lib/destinations";
import { MemberPage } from "@/components/member-page";
import { ResetPassword } from "@/components/reset-password";
import { Checkout } from "@/components/checkout";
import { FeatureLock } from "@/components/feature-lock";
import { googleReturnPath } from "@/lib/auth/google";

const titles: Record<string, string> = {
  login: "Sign in",
  join: "Join free",
  "forgot-password": "Forgot password",
  checkout: "Explorer+",
};
type Props = {
  params: Promise<{ path: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { path } = await params;
  return {
    title:
      titles[path.join("/")] ||
      path.at(-1)?.replaceAll("-", " ") ||
      "Unlock Paradise",
  };
}
export default async function PublicPage({ params, searchParams }: Props) {
  const { path } = await params;
  const key = path.join("/");
  if (key === "login" || key === "join") {
    const query = await searchParams;
    if (await currentSession()) {
      const destination = safeRedirect((await searchParams).redirect_to);
      redirect(
        /^\/(?:login|join)(?:\/|\?|$)/.test(destination)
          ? "/account/"
          : destination,
      );
    }
    return (
      <AuthForm
        route={key}
        next={googleReturnPath(query.redirect_to)}
        error={typeof query.error === "string" ? query.error : undefined}
      />
    );
  }
  if (key === "explorer-plus") {
    const query = await searchParams;
    const features: Record<string, string> = {
      bucketlist: "Bucketlist",
      portfolio: "Portfolio",
      itinerary: "Itinerary Planner",
    };
    return (
      <main id="upd-main" className="upd-main">
        <div className="p2-shell">
          <FeatureLock
            feature={
              features[String(query.feature)] || "Explorer+ destinations"
            }
          />
        </div>
      </main>
    );
  }
  if (key === "forgot-password") return <AuthForm route={key} />;
  if (["bucketlist", "portfolio"].includes(key))
    return <MemberPage kind={key} />;
  if (key === "reset-password") return <ResetPassword />;
  if (key === "checkout" && backendConfigured()) {
    const query = await searchParams;
    return (
      <Checkout
        returnTo={
          typeof query.return_to === "string" ? query.return_to : undefined
        }
        paymentReturn={query.payment === "return"}
        transactionId={
          typeof query.transaction_id === "string"
            ? query.transaction_id
            : undefined
        }
      />
    );
  }
  let html = fragment(key);
  const isArchive = path[0] === "place_category";
  if (backendConfigured() && isArchive) {
    if (path.length !== 2) notFound();
    const terms = await taxonomy();
    const category = terms.categories.find((c) => c.slug === path[1]);
    if (!category) notFound();
    html = html || fragment("area/ppc-north/beaches")!;
    html = html
      .replace(
        /<h1 class="upd-feed__title">[\s\S]*?<\/h1>/,
        `<h1 class="upd-feed__title"><span class="upd-feed__title-main">${escape(category.name)}</span></h1>`,
      )
      .replace(
        /<p class="upd-feed__desc">[\s\S]*?<\/p>/,
        `<p class="upd-feed__desc">${escape(category.description || "")}</p>`,
      );
    const thumb = category.taxonomy_media?.[0]?.media;
    if (mediaAvailable(thumb))
      html = html.replace(
        /--upd-feed-hero:url\('[^']*'\)/,
        `--upd-feed-hero:url('/api/media/${thumb.id}/')`,
      );
    else html = html.replace(/ style="--upd-feed-hero:[^"]*"/, "");
  }
  if (!html) notFound();
  if (backendConfigured() && isArchive) {
    const places = await findPlaces({
      category: path[1],
      limit: 500,
      memberState: true,
    });
    html = archiveMarkup(html, places, await viewerTier());
  }
  return (
    <>
      <OriginalMarkup html={html} />
      {isArchive && <ArchiveBehavior />}
    </>
  );
}
