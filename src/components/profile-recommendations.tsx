import { randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { findPlaces, type PlaceSummary } from "@/lib/repositories/places";
import { interests } from "@/lib/traveler";
import { mediaAvailable } from "@/lib/media-availability";
import { associationFocalPoint, withFocalPoint } from "@/lib/focal-point";
import { ContentImage } from "./ui/content-image";
import { ProfileRail } from "./profile-rail";
import { RefreshContent } from "./ui/refresh-content";

function cover(place: PlaceSummary) {
  return place.place_media.find(
    (item) => item.kind === "cover" && mediaAvailable(item.media),
  );
}

export async function ProfileRecommendations({
  db,
  premium,
  selectedInterests,
}: {
  db: SupabaseClient;
  premium: boolean;
  selectedInterests: readonly string[];
}) {
  const categories = interests
    .filter((interest) => selectedInterests.includes(interest.key))
    .flatMap((interest) => [...interest.categories]);
  const category = categories.length
    ? categories[randomInt(categories.length)]
    : undefined;
  let matches: PlaceSummary[] = [];
  let personalized = false;
  let unavailable = false;
  const eligible = (place: PlaceSummary) =>
    (premium || !place.vip_content) && Boolean(cover(place)?.media);
  try {
    matches = (await findPlaces({ category, limit: 30 }, db)).filter(eligible);
    personalized = Boolean(category && matches.length);
    if (category && !matches.length)
      matches = (await findPlaces({ limit: 40 }, db)).filter(eligible);
  } catch {
    unavailable = true;
  }
  const start = matches.length ? randomInt(matches.length) : 0;
  const places = [...matches.slice(start), ...matches.slice(0, start)].slice(
    0,
    6,
  );
  const cards = places.map((place, index) => {
    const photo = cover(place)!;
    return (
      <a
        className="profile-recommendation"
        href={`/place/${place.slug}/`}
        key={place.id}
      >
        <ContentImage
          src={withFocalPoint(
            `/api/media/${photo.media!.id}/?variant=medium_large`,
            associationFocalPoint(photo),
          )}
          sizes="(max-width: 700px) 92vw, 720px"
          alt=""
          fetchPriority={index === 0 ? "high" : "low"}
        />
        <div className="profile-recommendation__caption">
          <strong>{place.title}</strong>
          <span>{place.place_areas[0]?.areas.name}</span>
        </div>
      </a>
    );
  });
  return (
    <section
      className="profile-recommendations"
      aria-labelledby="profile-recommendations-title"
    >
      <h2 id="profile-recommendations-title">For your next adventure</h2>
      {personalized && <p>Based on your travel interests</p>}
      {unavailable ? (
        <RefreshContent message="Couldn’t load your recommendations." />
      ) : cards.length > 1 ? (
        <ProfileRail label="Recommended">
          <div className="profile-recommendations__rail">{cards}</div>
        </ProfileRail>
      ) : cards.length === 1 ? (
        cards[0]
      ) : (
        <p>
          <a href="/#palawan-map">Explore destinations on the map</a>
        </p>
      )}
    </section>
  );
}
