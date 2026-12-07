"use client";

import { useRef, useState } from "react";
import { useDecision } from "../ui/decision";
import { SearchInput } from "../ui/search-input";
import { adminRequest, LoadState, useAdminData } from "./shared";
import { StudioIcon } from "./studio-icon";

type Draft = {
  id: string;
  kind: "promotion" | "trip_update";
  title: string;
  body: string;
  audience: "all" | "area" | "interest" | "bucketlist";
  area_id: string | null;
  interest: string | null;
  place_id: string | null;
  verification: string;
};
type Campaign = Omit<Draft, "kind"> & {
  kind: Draft["kind"] | "test";
  state: "draft" | "scheduled" | "complete" | "cancelled";
  scheduled_at: string | null;
  submitted: number;
  failed: number;
  opens: number;
};
type StudioData = {
  weekly_promotions: 2 | 3;
  areas: { id: string; name: string; slug: string }[];
  campaigns: Campaign[];
  delivery_ready: boolean;
};

const stateLabel = {
  draft: "Draft",
  scheduled: "Scheduled",
  complete: "Complete",
  cancelled: "Cancelled",
};
const interestOptions = [
  ["beach", "Beaches and islands"],
  ["river", "Rivers and waterfalls"],
  ["mountain", "Mountain hikes"],
  ["culture", "Local visits"],
  ["food", "Food"],
  ["coffee", "Coffee"],
] as const;
const manila = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Manila",
});

function blankDraft(): Draft {
  return {
    id: crypto.randomUUID(),
    kind: "promotion",
    title: "",
    body: "",
    audience: "all",
    area_id: null,
    place_id: null,
    interest: null,
    verification: "",
  };
}

export function NotificationStudio({
  onDirty,
  onBusy,
}: {
  onDirty: (dirty: boolean) => void;
  onBusy: (busy: boolean) => void;
}) {
  const query = useAdminData("notifications");
  const data = query.data as unknown as StudioData | null;
  const [draft, setDraft] = useState(blankDraft);
  const [sendAt, setSendAt] = useState("");
  const [audienceCount, setAudienceCount] = useState<number>();
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const { ask, dialog } = useDecision();
  const promotion = draft.kind === "promotion";

  const update = (next: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...next }));
    onDirty(true);
    setAudienceCount(undefined);
    setMessage("");
    setError("");
  };
  function open(entry?: Campaign) {
    if (entry?.kind === "test") return;
    setDraft(
      entry
        ? {
            id: entry.id,
            kind: entry.kind,
            title: entry.title,
            body: entry.body,
            audience: entry.audience,
            area_id: entry.area_id,
            interest: entry.interest,
            place_id: entry.place_id,
            verification: entry.verification,
          }
        : blankDraft(),
    );
    setSendAt("");
    setAudienceCount(undefined);
    setError("");
    setMessage("");
    onDirty(false);
  }

  async function request(action: string, perform: () => Promise<void>) {
    if (busy) return;
    setBusy(action);
    onBusy(true);
    setError("");
    setMessage("");
    try {
      await perform();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Couldn’t complete the request.",
      );
    } finally {
      setBusy("");
      onBusy(false);
    }
  }
  const saveDraft = () =>
    adminRequest("notifications", "POST", { action: "save", ...draft });
  function submit(action: "preview" | "save" | "test" | "schedule") {
    if (!form.current?.reportValidity()) return;
    void request(action, async () => {
      if (action === "preview") {
        const preview = await adminRequest<{ audience_count: number }>(
          "notifications",
          "POST",
          { action, ...draft },
        );
        setAudienceCount(preview.audience_count);
        return;
      }
      if (
        action === "schedule" &&
        !(await ask(
          sendAt
            ? "Schedule this push notification for the eligible audience?"
            : "Send this push notification to the eligible audience?",
        ))
      )
        return;
      await saveDraft();
      onDirty(false);
      if (action === "save") setMessage("Draft saved.");
      else {
        const result = await adminRequest<{ scheduled_at?: string }>(
          "notifications",
          "POST",
          {
            action,
            id: draft.id,
            ...(action === "schedule" && sendAt
              ? { scheduled_at: `${sendAt}:00+08:00` }
              : {}),
          },
        );
        if (action === "test")
          setMessage("Test queued for your registered phone.");
        else {
          open();
          setMessage(
            result.scheduled_at
              ? `Push queued for ${manila.format(new Date(result.scheduled_at))} PHT.`
              : "Push queued.",
          );
        }
      }
      query.reload();
    });
  }

  return (
    <div className="studio-notifications">
      {(query.loading || query.error) && (
        <LoadState
          loading={query.loading}
          error={query.error}
          retry={query.reload}
        />
      )}
      {data && (
        <>
          {!data.delivery_ready && (
            <p className="studio-notifications__notice" role="status">
              Delivery setup is pending. You can save and preview drafts.
            </p>
          )}
          <div className="studio-notifications__toolbar">
            <label>
              Weekly promotion limit
              <select
                value={data.weekly_promotions}
                disabled={!!busy}
                onChange={(event) => {
                  const weekly_promotions = Number(event.target.value);
                  void request("cap", async () => {
                    await adminRequest("notifications", "POST", {
                      action: "cap",
                      weekly_promotions,
                    });
                    query.reload();
                    setMessage("Weekly limit updated.");
                  });
                }}
              >
                <option value="2">2 per traveler</option>
                <option value="3">3 per traveler</option>
              </select>
            </label>
            <button
              type="button"
              disabled={!!busy}
              onClick={() => {
                void (async () => {
                  if (
                    !(draft.title || draft.body) ||
                    (await ask(
                      "Start a new campaign? Unsaved edits will be cleared.",
                    ))
                  )
                    open();
                })();
              }}
            >
              <StudioIcon name="plus" size={17} /> New campaign
            </button>
          </div>

          <form
            ref={form}
            onSubmit={(event) => {
              event.preventDefault();
              submit("save");
            }}
            className="studio-notifications__composer"
          >
            <fieldset
              disabled={!!busy}
              className="studio-notifications__fields"
            >
              <legend>Compose push notification</legend>
              <label>
                Type
                <select
                  value={draft.kind}
                  onChange={(event) =>
                    update(
                      event.target.value === "trip_update"
                        ? {
                            kind: "trip_update",
                            audience: "all",
                            area_id: null,
                            interest: null,
                          }
                        : {
                            kind: "promotion",
                            place_id: null,
                            verification: "",
                          },
                    )
                  }
                >
                  <option value="promotion">Travel inspiration</option>
                  <option value="trip_update">
                    Verified destination update
                  </option>
                </select>
              </label>
              {promotion && (
                <>
                  <label>
                    Use an example
                    <select
                      value=""
                      onChange={(event) => {
                        const key = event.target.value;
                        if (key === "elnido")
                          update({
                            title: "El Nido is calling",
                            body: "Planning an island-hopping weekend? Find beaches and islands for your next Palawan trip.",
                            audience: "area",
                            area_id:
                              data.areas.find((area) => area.slug === "el-nido")
                                ?.id ?? null,
                            interest: null,
                          });
                        if (key === "bucket")
                          update({
                            title: "Saved for someday?",
                            body: "You have places worth visiting in your Bucketlist. Turn them into a day trip.",
                            audience: "bucketlist",
                            area_id: null,
                            interest: null,
                          });
                        if (key === "coffee")
                          update({
                            title: "A new stop for coffee lovers",
                            body: "Find a Palawan café to add to your next trip.",
                            audience: "interest",
                            area_id: null,
                            interest: "coffee",
                          });
                      }}
                    >
                      <option value="">Choose example copy</option>
                      <option value="elnido">El Nido is calling</option>
                      <option value="bucket">Bucketlist day trip</option>
                      <option value="coffee">Coffee lovers</option>
                    </select>
                  </label>
                  <label>
                    Audience
                    <select
                      value={draft.audience}
                      onChange={(event) =>
                        update({
                          audience: event.target.value as Draft["audience"],
                          area_id: null,
                          interest: null,
                        })
                      }
                    >
                      <option value="all">Everyone who opted in</option>
                      <option value="area">
                        Travelers interested in an area
                      </option>
                      <option value="bucketlist">
                        Travelers with 3+ saved places in an area
                      </option>
                      <option value="interest">
                        Travelers with a selected interest
                      </option>
                    </select>
                  </label>
                  {(draft.audience === "area" ||
                    draft.audience === "bucketlist") && (
                    <label>
                      Area
                      <select
                        required
                        value={draft.area_id ?? ""}
                        onChange={(event) =>
                          update({ area_id: event.target.value || null })
                        }
                      >
                        <option value="">Choose an area</option>
                        {data.areas.map((area) => (
                          <option key={area.id} value={area.id}>
                            {area.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {draft.audience === "interest" && (
                    <label>
                      Interest
                      <select
                        required
                        value={draft.interest ?? ""}
                        onChange={(event) =>
                          update({ interest: event.target.value || null })
                        }
                      >
                        <option value="">Choose an interest</option>
                        {interestOptions.map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              )}
              {!promotion && (
                <>
                  <DestinationChoice
                    value={draft.place_id}
                    onChange={(place_id) => update({ place_id })}
                  />
                  <label>
                    How did you verify the update?
                    <input
                      required
                      minLength={5}
                      maxLength={300}
                      value={draft.verification}
                      onChange={(event) =>
                        update({ verification: event.target.value })
                      }
                      placeholder="Official notice or operator confirmation"
                    />
                  </label>
                </>
              )}
              <label>
                Title{" "}
                <input
                  required
                  maxLength={70}
                  value={draft.title}
                  onChange={(event) => update({ title: event.target.value })}
                />
              </label>
              <label>
                Message{" "}
                <textarea
                  required
                  rows={3}
                  maxLength={180}
                  value={draft.body}
                  onChange={(event) => update({ body: event.target.value })}
                />
              </label>
              <label>
                Schedule (Philippine time)
                <input
                  type="datetime-local"
                  value={sendAt}
                  onChange={(event) => {
                    setSendAt(event.target.value);
                    onDirty(true);
                  }}
                />
              </label>
              <p className="studio-notifications__hint">
                {promotion
                  ? "Promotions go out between 9 AM and 7 PM Philippine time. Leave the time blank to send at the next available time."
                  : "This update goes to travelers with an upcoming visit and trip reminders enabled."}
              </p>
            </fieldset>

            <aside
              className="studio-notifications__preview"
              aria-label="Phone preview"
            >
              <h2>Phone preview</h2>
              <div className="studio-notifications__sample">
                <div>
                  <StudioIcon name="notifications" size={17} /> Unlock Paradise
                </div>
                <strong>{draft.title.trim() || "Notification title"}</strong>
                <p>{draft.body.trim() || "Your message appears here."}</p>
              </div>
              <p aria-live="polite">
                {audienceCount === undefined
                  ? "Preview the eligible audience before scheduling."
                  : `${audienceCount.toLocaleString("en-PH")} eligible ${audienceCount === 1 ? "traveler" : "travelers"} now`}
              </p>
              <button
                type="button"
                disabled={!!busy}
                onClick={() => submit("preview")}
              >
                {busy === "preview" ? "Checking…" : "Preview audience"}
              </button>
              <div className="admin-actions">
                <button type="submit" disabled={!!busy}>
                  {busy === "save" ? "Saving…" : "Save draft"}
                </button>
                <button
                  type="button"
                  disabled={!!busy || !data.delivery_ready}
                  onClick={() => submit("test")}
                >
                  {busy === "test" ? "Queuing…" : "Send me a test"}
                </button>
                <button
                  type="button"
                  className="admin-primary"
                  disabled={!!busy || !data.delivery_ready}
                  onClick={() => submit("schedule")}
                >
                  {busy === "schedule"
                    ? "Queuing…"
                    : sendAt
                      ? "Schedule push"
                      : "Send now"}
                </button>
              </div>
            </aside>
          </form>
          {error && (
            <p className="studio-notifications__error" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="studio-notifications__notice" role="status">
              {message}
            </p>
          )}

          <section
            className="studio-notifications__history"
            aria-labelledby="push-history"
          >
            <div className="studio-notifications__toolbar">
              <h2 id="push-history">Campaign history</h2>
              <button
                type="button"
                onClick={query.reload}
                disabled={query.loading}
              >
                Refresh
              </button>
            </div>
            {!data.campaigns.length && (
              <p>Save a draft to start your first campaign.</p>
            )}
            {data.campaigns.map((entry) => (
              <article key={entry.id} className="studio-notifications__entry">
                <div>
                  <h3>{entry.title}</h3>
                  <p>
                    {stateLabel[entry.state]}
                    {entry.scheduled_at
                      ? ` · ${manila.format(new Date(entry.scheduled_at))} PHT`
                      : ""}
                  </p>
                </div>
                <span>
                  {entry.submitted} submitted · {entry.opens ?? 0} opened ·{" "}
                  {entry.failed} failed or unconfirmed
                </span>
                <div className="admin-actions">
                  {entry.state === "draft" && (
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => {
                        void (async () => {
                          if (
                            !(draft.title || draft.body) ||
                            (await ask(
                              "Open another draft? Unsaved edits will be cleared.",
                            ))
                          )
                            open(entry);
                        })();
                      }}
                    >
                      Edit
                    </button>
                  )}
                  {(entry.state === "draft" || entry.state === "scheduled") && (
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() =>
                        void request("cancel", async () => {
                          if (!(await ask("Cancel this campaign?"))) return;
                          await adminRequest("notifications", "POST", {
                            action: "cancel",
                            id: entry.id,
                          });
                          if (draft.id === entry.id) open();
                          query.reload();
                          setMessage("Campaign cancelled.");
                        })
                      }
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </article>
            ))}
          </section>
        </>
      )}
      {dialog}
    </div>
  );
}

function DestinationChoice({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const [search, setSearch] = useState("");
  const query = useAdminData(
    search.trim().length >= 2
      ? "places?search=" + encodeURIComponent(search.trim())
      : null,
  );
  const rows = query.data?.data ?? [];
  return (
    <div className="studio-notifications__destination">
      <SearchInput
        value={search}
        onValueChange={setSearch}
        preventSubmit
        placeholder="Find a destination"
        label="Search destinations"
      />
      <label>
        Destination
        <select
          required
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value || null)}
        >
          <option value="">Choose a destination</option>
          {value && !rows.some((row) => row.id === value) && (
            <option value={value}>Selected destination</option>
          )}
          {rows.map((row) => (
            <option key={String(row.id)} value={String(row.id)}>
              {String(row.title)}
            </option>
          ))}
        </select>
      </label>
      {(query.loading || query.error) && (
        <LoadState
          loading={query.loading}
          error={query.error}
          retry={query.reload}
        />
      )}
    </div>
  );
}
