"use client";

import { useState, type ReactNode } from "react";
import { ProfileRail } from "./profile-rail";

export function ProfileCollections({
  savedCount,
  visitedCount,
  saved,
  visited,
}: {
  savedCount: number;
  visitedCount: number;
  saved: ReactNode;
  visited: ReactNode;
}) {
  const [kind, setKind] = useState<"bucketlist" | "portfolio">("bucketlist");
  const isPortfolio = kind === "portfolio";
  const title = isPortfolio ? "Portfolio" : "Bucketlist";
  const cards = isPortfolio ? visited : saved;

  return (
    <section className="profile-collections" aria-label="Your destinations">
      <div
        className="profile-collection-switch"
        role="group"
        aria-label="Collection"
      >
        <button
          type="button"
          aria-pressed={!isPortfolio}
          onClick={() => setKind("bucketlist")}
        >
          Bucketlist <span>{savedCount}</span>
        </button>
        <button
          type="button"
          aria-pressed={isPortfolio}
          onClick={() => setKind("portfolio")}
        >
          Portfolio <span>{visitedCount}</span>
        </button>
      </div>
      <section
        className="upd-profile__section profile-collection-section"
        aria-labelledby="profile-collection-heading"
      >
        <div className="upd-profile__sectionhead">
          <h2 id="profile-collection-heading">{title}</h2>
          <a href={isPortfolio ? "/portfolio/" : "/bucketlist/"}>
            Open full {title} ›
          </a>
        </div>
        {cards ? (
          <ProfileRail key={kind} label={title}>
            {cards}
          </ProfileRail>
        ) : (
          <div className="upd-bucketlist-empty">
            <p>
              {isPortfolio
                ? "Visit destinations to mark them unlocked and build up your Portfolio."
                : "Save places you’d like to explore on your next trip."}
            </p>
            <a className="upd-btn upd-btn--primary" href="/#palawan-map">
              {isPortfolio ? "Start unlocking" : "Browse destinations"}
            </a>
          </div>
        )}
      </section>
    </section>
  );
}
