import {
  archetypes,
  interests,
  normalizeInterests,
  type TravelPreferences,
  type PublicTravelerBadge,
} from "@/lib/traveler";
import { Icon } from "./icon";
import { TravelerTitle } from "./traveler-title";
export function TravelerBadges({
  identity,
  showInterests = true,
}: {
  identity: Pick<PublicTravelerBadge, "archetype" | "interests">;
  showInterests?: boolean;
}) {
  const archetype = archetypes[identity.archetype];
  if (!archetype) return null;
  return (
    <div className="td-badges" aria-label="Traveler identity badges">
      <span className="td-badge td-badge--primary">
        <Icon name={archetype.icon} size={14} />
        {archetype.label}
      </span>
      {showInterests &&
        identity.interests.slice(0, 2).map((key) => {
          const interest = interests.find((i) => i.key === key);
          return interest ? (
            <span key={key} className="td-badge">
              {interest.label}
            </span>
          ) : null;
        })}
    </div>
  );
}
export function TravelerIdentity({
  preferences,
}: {
  preferences: TravelPreferences | null;
}) {
  if (preferences?.status !== "completed") return null;
  const identity =
    archetypes[preferences.archetype] || archetypes["curious-explorer"];
  const selected = normalizeInterests(preferences.interests);
  return (
    <section className="td-identity" aria-label="Traveler identity">
      <div className="td-identity__heading">
        {selected.length ? (
          <details className="td-identity__disclosure">
            <summary aria-label={`${identity.label}, traveler interests`}>
              <TravelerTitle selected={selected} compact disclosure>
                {identity.label}
              </TravelerTitle>
            </summary>
            <ul className="traveler-likes" aria-label="Traveler interests">
              {interests
                .filter((interest) => selected.includes(interest.key))
                .map((interest) => (
                  <li key={interest.key}>{interest.label}</li>
                ))}
            </ul>
          </details>
        ) : (
          <h2>
            <TravelerTitle selected={selected} compact>
              {identity.label}
            </TravelerTitle>
          </h2>
        )}
      </div>
    </section>
  );
}
