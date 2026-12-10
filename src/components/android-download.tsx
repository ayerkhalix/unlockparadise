import Image from "next/image";
import { androidRelease } from "@/lib/mobile-download";
import styles from "./android-download.module.css";

function storeListing(value: string | undefined, origin: string) {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.origin === origin && url.pathname !== "/") return url.href;
  } catch {
    return;
  }
}

export function AndroidDownload({
  standalone = false,
}: {
  standalone?: boolean;
}) {
  const Heading = standalone ? "h1" : "h2";
  const stores = [
    {
      href: storeListing(
        process.env.APP_STORE_APP_URL,
        "https://apps.apple.com",
      ),
      image: "/site/app-store-badge.svg",
      label: "Download on the App Store",
      width: 120,
      height: 40,
    },
    {
      href: storeListing(
        process.env.GOOGLE_PLAY_APP_URL,
        "https://play.google.com",
      ),
      image: "/site/google-play-badge.png",
      label: "Get it on Google Play",
      width: 646,
      height: 250,
    },
  ];
  return (
    <section
      id="android-app"
      aria-labelledby="android-app-title"
      tabIndex={-1}
      className={styles.section}
    >
      <div className={styles.content}>
        <Heading id="android-app-title" className={styles.title}>
          Unlock Paradise on mobile
        </Heading>
        <p>
          Explore the Palawan map, save places to your Bucketlist, and build
          itineraries from your phone.
        </p>
        <div className={styles.stores} role="group" aria-label="App stores">
          {stores.map(({ href, image, label, width, height }) => {
            const badge = (
              <Image
                src={image}
                alt={label}
                width={width}
                height={height}
                unoptimized
              />
            );
            return href ? (
              <a key={image} href={href} className={styles.storeBadge}>
                {badge}
              </a>
            ) : (
              <span key={image} className={styles.storeBadge}>
                {badge}
              </span>
            );
          })}
        </div>
        <div className={styles.apk}>
          <a
            className="p2-button"
            href="/download/android/"
            aria-describedby="android-app-version"
          >
            Download Android APK
          </a>
          <p id="android-app-version" className={styles.version}>
            v{androidRelease.version} · {androidRelease.size}
          </p>
          <details className={styles.install}>
            <summary>How to install</summary>
            <p>
              On your Android phone, open the downloaded APK and tap Install. If
              Android asks for permission, allow installs from the browser or
              file app you used to open it.
            </p>
          </details>
        </div>
      </div>
      <div className={styles.preview}>
        <Image
          src="/site/optimized/android-app-map-beta-12.webp"
          alt="The Palawan map in the Android app with destination areas and bottom navigation"
          width={720}
          height={1600}
          loading={standalone ? "eager" : "lazy"}
          unoptimized
        />
      </div>
    </section>
  );
}
