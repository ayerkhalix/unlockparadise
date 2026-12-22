import type { Destination } from "@/lib/destinations";
import { safeHtml } from "@/lib/html";
import { paragraphs } from "@/lib/paragraphs";
import {
  guideFactLabels,
  guideFactsInput,
  travelLegInput,
} from "@/lib/guide-fields";
import { z } from "zod";

export function destinationTravelLegs(legs: unknown) {
  const parsed = z
    .array(travelLegInput)
    .max(20)
    .safeParse(legs ?? []);
  return parsed.success ? parsed.data : [];
}

export function TravelJourney({ place }: { place: Destination }) {
  const info = place.travel;
  const legs = destinationTravelLegs(info?.legs);
  if (legs.length) {
    const moving = legs.every((leg) => leg.minutes !== null)
      ? legs.reduce(
          (sum, leg) => ({
            min: sum.min + (leg.minutes ?? 0),
            max: sum.max + (leg.max_minutes ?? leg.minutes ?? 0),
          }),
          { min: 0, max: 0 },
        )
      : null;
    return (
      <section className="p2-journey" aria-label="Getting there">
        <h2>Getting there</h2>
        <ol>
          {legs.map((leg, index) => (
            <li key={index}>
              <span className="p2-journey-dot" />
              <div>
                <strong>
                  {leg.from} → {leg.to}
                </strong>
                <p>
                  {leg.mode}
                  {leg.minutes === null
                    ? ""
                    : ` · ${leg.minutes}${leg.max_minutes !== null && leg.max_minutes !== leg.minutes ? "–" + leg.max_minutes : ""} min`}
                </p>
                {leg.wait_minutes !== null && (
                  <p>Transfer wait · {leg.wait_minutes} min</p>
                )}
              </div>
            </li>
          ))}
        </ol>
        {moving && (
          <p>
            Travel time · {moving.min}
            {moving.min !== moving.max ? "–" + moving.max : ""} min
          </p>
        )}
        {info?.travel_notes && (
          <p className="p2-travel-note">{info.travel_notes}</p>
        )}
      </section>
    );
  }
  if (!info?.boat_required) return null;
  return (
    <section className="p2-journey" aria-label="Journey by road and boat">
      <h2>Getting there by road and boat</h2>
      <ol>
        <li>
          <span className="p2-journey-dot" />
          <div>
            <strong>{info.journey_start || "City proper"}</strong>
            <p>
              Travel by road:{" "}
              {info.road_minutes != null
                ? `${info.road_minutes} min`
                : "duration unspecified"}
            </p>
          </div>
        </li>
        <li>
          <span className="p2-journey-dot" />
          <div>
            <strong>
              {info.departure_port ||
                "Departure port / access point unspecified"}
            </strong>
            <p>
              Boat ride:{" "}
              {info.boat_minutes != null
                ? `${info.boat_minutes} min`
                : "duration unspecified"}
            </p>
          </div>
        </li>
        <li>
          <span className="p2-journey-dot" />
          <div>
            <strong>{place.title}</strong>
          </div>
        </li>
      </ol>
      {info.travel_notes && (
        <p className="p2-travel-note">{info.travel_notes}</p>
      )}
    </section>
  );
}
export function EditorialGuide({
  place,
  travelVisible = true,
}: {
  place: Destination;
  travelVisible?: boolean;
}) {
  const facts = guideFactsInput.safeParse(place.guideFacts ?? {});
  const entries = facts.success
    ? (Object.entries(facts.data) as [keyof typeof guideFactLabels, string][])
    : [];
  if (!place.introduction && !place.additionalContent && !entries.length)
    return null;
  return (
    <section className="p2-editorial" aria-labelledby="place-guide-title">
      <header>
        <span className="p2-eyebrow">Your destination guide</span>
        <h2 id="place-guide-title">A closer look at {place.title}</h2>
      </header>
      {!!entries.length && (
        <dl className="p2-guide-facts">
          {entries.map(([key, value]) => (
            <div key={key}>
              <dt>{guideFactLabels[key]}</dt>
              <dd>
                {value.startsWith("https://") ? (
                  <a href={value} target="_blank" rel="noopener noreferrer">
                    Open {guideFactLabels[key].toLowerCase()} ↗
                  </a>
                ) : (
                  value
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <div
        className="p2-guide-copy"
        dangerouslySetInnerHTML={{
          __html: safeHtml(paragraphs(place.introduction)),
        }}
      />
      {place.additionalContent && (
        <div
          className="p2-guide-copy p2-guide-copy--more"
          dangerouslySetInnerHTML={{
            __html: safeHtml(paragraphs(place.additionalContent)),
          }}
        />
      )}
      {travelVisible &&
        !place.travel?.legs?.length &&
        !place.travel?.boat_required &&
        place.travel?.travel_notes && (
          <aside className="p2-travel-note">
            <h3>Travel notes</h3>
            <p>{place.travel.travel_notes}</p>
          </aside>
        )}
    </section>
  );
}
