"use client";

import { useState } from "react";
import { guideFactLabels, type TravelLeg } from "@/lib/guide-fields";
import { guideDisplayFields } from "@/lib/permissions/display";

const modes: TravelLeg["mode"][] = [
  "Road",
  "Car",
  "Motorcycle",
  "4x4",
  "Boat",
  "Hike",
  "Walk",
  "Other",
];
const times = [
  ["minutes", "Minutes"],
  ["max_minutes", "Maximum minutes"],
  ["wait_minutes", "Transfer wait (min)"],
] as const;
export const guideDisplayLabels = {
  description: "Description",
  gallery: "Gallery",
  area_location: "Location",
  travel_time: "Travel information",
  accessible_by: "Transport modes",
  assets: "Destination assets",
  weekdays_crowd: "Weekday crowd",
  weekends_crowd: "Weekend crowd",
};

export function GuideFieldsEditor({
  details,
  onChange,
}: {
  details: Record<string, unknown>;
  onChange: () => void;
}) {
  const [legs, setLegs] = useState(() =>
    ((details.travel_legs ?? []) as TravelLeg[]).map((leg, i) => ({
      id: i,
      leg,
    })),
  );
  const [nextId, setNextId] = useState(legs.length);
  const facts = (details.guide_facts ?? {}) as Record<string, string>;
  const visibility = (details.guide_display ?? {}) as Record<string, boolean>;
  function changeLeg(index: number, update: Partial<TravelLeg>) {
    setLegs((current) =>
      current.map((item, i) =>
        i === index ? { ...item, leg: { ...item.leg, ...update } } : item,
      ),
    );
    onChange();
  }
  return (
    <>
      <details className="studio-form-section">
        <summary>Travel legs</summary>
        <p className="catalog-choice__hint">
          Add legs in travel order. Wait time is shown separately. The road and
          boat fields supply the route when no legs are set.
        </p>
        <input
          type="hidden"
          name="travel_legs"
          value={JSON.stringify(legs.map(({ leg }) => leg))}
        />
        {legs.map(({ id, leg }, index) => (
          <fieldset className="p2-fieldset" key={id}>
            <legend>Leg {index + 1}</legend>
            <div className="admin-fields">
              <label>
                Mode
                <select
                  value={leg.mode}
                  onChange={(event) =>
                    changeLeg(index, {
                      mode: event.target.value as TravelLeg["mode"],
                    })
                  }
                >
                  {modes.map((mode) => (
                    <option key={mode}>{mode}</option>
                  ))}
                </select>
              </label>
              <label>
                From
                <input
                  maxLength={200}
                  value={leg.from}
                  onChange={(event) =>
                    changeLeg(index, { from: event.target.value })
                  }
                />
              </label>
              <label>
                To
                <input
                  maxLength={200}
                  value={leg.to}
                  onChange={(event) =>
                    changeLeg(index, { to: event.target.value })
                  }
                />
              </label>
              {times.map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    type="number"
                    min="0"
                    max="100000"
                    step="any"
                    value={leg[key] ?? ""}
                    onChange={(event) =>
                      changeLeg(index, {
                        [key]:
                          event.target.value === ""
                            ? null
                            : Number(event.target.value),
                      })
                    }
                  />
                </label>
              ))}
            </div>
            <div className="p2-actions">
              {[-1, 1].map((direction) => (
                <button
                  type="button"
                  key={direction}
                  disabled={
                    index + direction < 0 || index + direction >= legs.length
                  }
                  onClick={() => {
                    const next = [...legs];
                    [next[index], next[index + direction]] = [
                      next[index + direction],
                      next[index],
                    ];
                    setLegs(next);
                    onChange();
                  }}
                >
                  {direction < 0 ? "Move up" : "Move down"}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setLegs(legs.filter((item) => item.id !== id));
                  onChange();
                }}
              >
                Remove leg
              </button>
            </div>
          </fieldset>
        ))}
        <button
          type="button"
          disabled={legs.length >= 20}
          onClick={() => {
            setLegs([
              ...legs,
              {
                id: nextId,
                leg: {
                  mode: "Road",
                  from: legs.at(-1)?.leg.to || "",
                  to: "",
                  minutes: null,
                  max_minutes: null,
                  wait_minutes: null,
                },
              },
            ]);
            setNextId(nextId + 1);
            onChange();
          }}
        >
          Add travel leg
        </button>
      </details>
      <details className="studio-form-section">
        <summary>Visitor facts and links</summary>
        <p className="catalog-choice__hint">
          Fill in the fields that apply to this Place. Saved facts take priority
          over facts found in the description.
        </p>
        <div className="admin-fields">
          {Object.entries(guideFactLabels).map(([key, label]) => {
            const link = [
              "website",
              "facebook",
              "instagram",
              "booking_url",
            ].includes(key);
            return (
              <label key={key}>
                {label}
                <input
                  name={"fact_" + key}
                  type={link ? "url" : "text"}
                  maxLength={link ? 2048 : 280}
                  defaultValue={facts[key] || ""}
                />
              </label>
            );
          })}
        </div>
      </details>
      <details className="studio-form-section">
        <summary>Guide display</summary>
        <div className="admin-fields">
          {guideDisplayFields.map((field) => (
            <label key={field}>
              {guideDisplayLabels[field]}
              <select
                name={"display_" + field}
                defaultValue={
                  typeof visibility[field] === "boolean"
                    ? String(visibility[field])
                    : ""
                }
              >
                <option value="">Use site setting</option>
                <option value="true">Show</option>
                <option value="false">Hide</option>
              </select>
            </label>
          ))}
        </div>
      </details>
    </>
  );
}
