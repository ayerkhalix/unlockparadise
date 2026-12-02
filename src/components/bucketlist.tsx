"use client";
import { SearchInput } from "./ui/search-input";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import {
  notify,
  notifyUndo,
  recoverableRead,
  RequestFailure,
  requestJSON,
} from "@/lib/client-api";
import { captureInterest } from "@/lib/analytics-client";
import { useReconnect } from "@/lib/use-reconnect";
import { Icon } from "./icon";
import type { TravelPlace } from "@/lib/planning";
import { ContentImage } from "./ui/content-image";
import { LoadingCompass } from "./ui/travel-loading";
import { SavedPlacesHeading, SavedPlacesSkeleton } from "./saved-places-layout";
import { Skeleton } from "./ui/skeleton";
import { useBrowseSession } from "./browse-session";
export type SavedRecord = {
  place_id: string;
  saved_at: string | null;
  visited_at: string | null;
  place: TravelPlace | null;
};
export function useSavedPlaces(enabled: boolean, kind = "bucketlist") {
  const session = useBrowseSession();
  const cacheKey = `saved:${kind}`;
  const cached = enabled ? session?.read<SavedRecord[]>(cacheKey) : undefined;
  const [rows, setRows] = useState<SavedRecord[]>(cached || []);
  const rowsRef = useRef(rows);
  const [loading, setLoading] = useState(enabled && !cached);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    if (!enabled) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const result = await recoverableRead<{ data: SavedRecord[] }>(
        "/api/v1/" + kind + "/",
        controller.signal,
      );
      if (controller.signal.aborted) return;
      session?.write(cacheKey, result.data);
      rowsRef.current = result.data;
      setRows(result.data);
      setError("");
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (
        failure instanceof RequestFailure &&
        [401, 403].includes(failure.status)
      ) {
        session?.remove(cacheKey);
        rowsRef.current = [];
        setRows([]);
      }
      setError((failure as Error).message);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [enabled, kind, session, cacheKey]);
  useReconnect(load);
  useEffect(() => {
    const refresh = () => void load();
    queueMicrotask(refresh);
    window.addEventListener("upd:member-places", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      request.current?.abort();
      window.removeEventListener("upd:member-places", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [load]);

  function apply(changed: SavedRecord[], restoring: boolean) {
    request.current?.abort();
    const ids = new Set(changed.map((row) => row.place_id));
    const current = rowsRef.current.filter((row) => !ids.has(row.place_id));
    const next = restoring ? [...changed, ...current] : current;
    rowsRef.current = next;
    setRows(next);
    session?.write(cacheKey, next);
    setLoading(false);
    setError("");
  }
  return { rows, loading, error, reload: load, apply };
}

const bucketlistPhotoSizes =
  "(max-width: 640px) calc(100vw - 34px), (max-width: 800px) calc(50vw - 33px), (max-width: 1100px) calc(50vw - 41px), (max-width: 1240px) calc(33.33vw - 36px), 379px";
const portfolioPhotoSizes =
  "(max-width: 520px) calc(100vw - 34px), (max-width: 800px) calc(50vw - 33px), (max-width: 1100px) calc(50vw - 41px), (max-width: 1240px) calc(33.33vw - 36px), 379px";

type BucketlistSelection = {
  active: boolean;
  ids: Set<string>;
  busy: boolean;
  toggle: (id: string) => void;
  remove: (rows: SavedRecord[]) => Promise<void>;
};

function SelectionCover({
  row,
  selection,
  first,
}: {
  row: SavedRecord;
  first: boolean;
  selection: BucketlistSelection;
}) {
  const press = useRef<{
    timer: ReturnType<typeof setTimeout>;
    x: number;
    y: number;
  } | null>(null);
  const suppressClick = useRef(false);
  function clearPress() {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  }
  useEffect(() => clearPress, []);
  function handlePress(event: PointerEvent<HTMLDivElement>) {
    if (
      selection.active ||
      selection.busy ||
      !event.isPrimary ||
      event.button !== 0
    )
      return;
    clearPress();
    suppressClick.current = false;
    press.current = {
      x: event.clientX,
      y: event.clientY,
      timer: setTimeout(() => {
        suppressClick.current = true;
        selection.toggle(row.place_id);
      }, 480),
    };
  }
  const place = row.place;
  const photo = place?.image ? (
    <ContentImage
      src={place.image}
      alt=""
      sizes={bucketlistPhotoSizes}
      fetchPriority={first ? "high" : undefined}
    />
  ) : (
    <span className="p2-image-placeholder" aria-hidden="true">
      <Icon name="Explore" />
    </span>
  );
  return (
    <div
      className="bucketlist-card-cover"
      onPointerDown={handlePress}
      onPointerMove={(event) => {
        if (
          press.current &&
          Math.hypot(
            event.clientX - press.current.x,
            event.clientY - press.current.y,
          ) > 10
        )
          clearPress();
      }}
      onPointerUp={clearPress}
      onPointerCancel={clearPress}
      onPointerLeave={clearPress}
      onContextMenu={(event) => {
        if (suppressClick.current || press.current) event.preventDefault();
      }}
      onClickCapture={(event) => {
        if (!suppressClick.current) return;
        event.preventDefault();
        event.stopPropagation();
        suppressClick.current = false;
      }}
    >
      {selection.active ? (
        <button
          type="button"
          className="bucketlist-select-card"
          aria-label={place?.title || "Unavailable destination"}
          aria-pressed={selection.ids.has(row.place_id)}
          disabled={selection.busy}
          onClick={() => selection.toggle(row.place_id)}
        >
          {photo}
          <span className="bucketlist-select-check" aria-hidden="true">
            {selection.ids.has(row.place_id) && (
              <svg
                viewBox="0 0 20 20"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m4 10 4 4 8-8" />
              </svg>
            )}
          </span>
        </button>
      ) : place ? (
        <a href={"/place/" + place.slug + "/"} tabIndex={-1} aria-hidden="true">
          {photo}
        </a>
      ) : (
        photo
      )}
    </div>
  );
}

export function SavedPlaces({
  rows,
  compact = false,
  kind = "bucketlist",
  selection,
}: {
  rows: SavedRecord[];
  compact?: boolean;
  kind?: "bucketlist" | "portfolio";
  selection?: BucketlistSelection;
}) {
  return (
    <div
      className={
        compact
          ? "p2-saved-list"
          : selection
            ? "p2-place-grid bucketlist-card-grid"
            : "p2-place-grid"
      }
    >
      {rows.map((row, index) => (
        <article
          className="p2-saved-card"
          key={row.place_id}
          data-selected={selection?.ids.has(row.place_id) || undefined}
        >
          {selection ? (
            <SelectionCover
              row={row}
              selection={selection}
              first={index === 0}
            />
          ) : row.place?.image ? (
            <a
              href={`/place/${row.place.slug}/`}
              tabIndex={-1}
              aria-hidden="true"
            >
              <ContentImage
                src={row.place.image}
                alt=""
                sizes={
                  compact
                    ? "(max-width: 520px) 76px, 104px"
                    : portfolioPhotoSizes
                }
                fetchPriority={!compact && index === 0 ? "high" : undefined}
              />
            </a>
          ) : (
            <div className="p2-image-placeholder" aria-hidden="true">
              ◇
            </div>
          )}
          <div className="p2-saved-card__body">
            <span className="p2-eyebrow">
              {row.place?.area || "Saved Place"}
            </span>
            <h3>
              {row.place && !selection?.active ? (
                <a href={`/place/${row.place.slug}/`}>{row.place.title}</a>
              ) : (
                row.place?.title || "Place unavailable"
              )}
            </h3>
            <p className="p2-muted">
              {row.place?.category ||
                "This Place may be unpublished or outside your membership."}
            </p>
            {!selection?.active && (
              <div className="p2-actions">
                {row.place && (
                  <button
                    type="button"
                    className="p2-button p2-button--quiet"
                    data-add-itinerary={row.place_id}
                    disabled={selection?.busy}
                  >
                    Add to Itinerary
                  </button>
                )}
                {selection ? (
                  <button
                    type="button"
                    className="p2-icon bucketlist-card-remove"
                    aria-label={
                      "Remove " +
                      (row.place?.title || "destination") +
                      " from Bucketlist"
                    }
                    disabled={selection.busy}
                    onClick={() => void selection.remove([row])}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="22"
                      height="22"
                      aria-hidden="true"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                    >
                      <path d="M6 4h12v16l-6-4-6 4z" />
                      <path d="M9 10.5l2 2 4-4" />
                    </svg>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="p2-icon"
                    data-member-op={kind === "portfolio" ? "unvisit" : "unsave"}
                    data-place-uuid={row.place_id}
                    aria-pressed="true"
                    aria-label={
                      kind === "portfolio"
                        ? "Remove from Portfolio"
                        : "Remove from Bucketlist"
                    }
                    data-tooltip={
                      kind === "portfolio"
                        ? "Remove from Portfolio"
                        : "Remove from Bucketlist"
                    }
                  >
                    ×
                  </button>
                )}
              </div>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
export function SavedPlacesPage({
  kind = "bucketlist",
}: {
  kind?: "bucketlist" | "portfolio";
}) {
  const portfolio = kind === "portfolio";
  const searchLabel = portfolio
    ? "Search visited Places"
    : "Search saved Places";
  const { rows, loading, error, reload, apply } = useSavedPlaces(true, kind);
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const selected = rows.filter((row) => selection?.has(row.place_id));
  function toggle(id: string) {
    if (lock.current) return;
    setSelection((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function change(items: SavedRecord[], restoring: boolean) {
    if (lock.current) throw new Error("Your Bucketlist is still updating.");
    lock.current = true;
    setBusy(true);
    try {
      const confirmed: SavedRecord[] = [];
      // Limit concurrent writes without blocking individual failures.
      for (let i = 0; i < items.length; i += 4) {
        const batch = items.slice(i, i + 4);
        const results = await Promise.allSettled(
          batch.map(async (row) => {
            const result = await requestJSON<{ data: { saved: boolean } }>(
              "/api/v1/bucketlist/",
              "POST",
              { place_id: row.place_id, op: restoring ? "save" : "unsave" },
              AbortSignal.timeout(15_000),
            );
            if (result.data.saved !== restoring)
              throw new Error("Couldn’t update this destination.");
            return row;
          }),
        );
        for (const result of results)
          if (result.status === "fulfilled") confirmed.push(result.value);
      }
      if (confirmed.length) {
        apply(confirmed, restoring);
        confirmed.forEach(({ place_id }) =>
          captureInterest(
            restoring ? "place_saved" : "place_removed_from_bucketlist",
            { place_id },
          ),
        );
        window.dispatchEvent(new Event("upd:member-places"));
      } else {
        // A timed-out response may have reached the server.
        void reload();
      }
      return confirmed;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function remove(items: SavedRecord[]) {
    if (!items.length || lock.current) return;
    const removed = await change(items, false);
    if (!removed.length) {
      notify(
        "Couldn’t remove those destinations. Try again when you’re connected.",
        true,
      );
      return;
    }
    setSelection((previous) => {
      if (!previous) return null;
      const remaining = new Set(previous);
      removed.forEach((row) => remaining.delete(row.place_id));
      return remaining.size ? remaining : null;
    });
    let pendingUndo = removed;
    notifyUndo(
      removed.length < items.length
        ? `${removed.length} of ${items.length} removed. The others are still selected.`
        : removed.length === 1
          ? "Removed from your Bucketlist."
          : `${removed.length} destinations removed from your Bucketlist.`,
      async () => {
        const restored = await change(pendingUndo, true);
        const restoredIds = new Set(restored.map((row) => row.place_id));
        pendingUndo = pendingUndo.filter(
          (row) => !restoredIds.has(row.place_id),
        );
        if (pendingUndo.length)
          throw new Error(
            "Some destinations couldn’t be restored. Try Undo again.",
          );
        notify("Restored to your Bucketlist.");
      },
    );
  }
  const [search, setSearch] = useState(""),
    [area, setArea] = useState(""),
    [category, setCategory] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const filtered = rows.filter(
    (r) =>
      (r.place?.title || "Place unavailable")
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (!area || r.place?.area === area) &&
      (!category || r.place?.category === category),
  );
  return (
    <>
      <SavedPlacesHeading
        kind={kind}
        action={
          loading && !portfolio ? (
            <Skeleton className="skeleton-select" />
          ) : !portfolio && (rows.length > 0 || selection) ? (
            <button
              className="p2-button p2-button--quiet bucketlist-selection-toggle"
              type="button"
              disabled={busy}
              aria-pressed={Boolean(selection)}
              onClick={() => setSelection(selection ? null : new Set())}
            >
              {selection ? "Done" : "Select"}
            </button>
          ) : undefined
        }
      />
      {rows.length > 0 && (
        <div className="p2-saved-filter-disclosure">
          <button
            type="button"
            className="p2-button p2-button--quiet p2-saved-filter-toggle"
            aria-expanded={filtersOpen}
            aria-controls={filtersId}
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            Search and filters
          </button>
          <div
            className="p2-saved-filter-panel"
            id={filtersId}
            inert={!filtersOpen}
          >
            <div className="p2-saved-filter-body">
              <div className="p2-filters">
                <label>
                  {searchLabel}
                  <SearchInput
                    label={searchLabel}
                    value={search}
                    onValueChange={setSearch}
                    placeholder="Find a destination"
                  />
                </label>
                <label>
                  Area
                  <select
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                  >
                    <option value="">All areas</option>
                    {[
                      ...new Set(
                        rows.map((r) => r.place?.area).filter(Boolean),
                      ),
                    ].map((a) => (
                      <option key={a}>{a}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Category
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    <option value="">All categories</option>
                    {[
                      ...new Set(
                        rows.map((r) => r.place?.category).filter(Boolean),
                      ),
                    ].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          </div>
        </div>
      )}
      {error && (
        <div className="p2-error" role="status">
          <p>{error}</p>
          <button
            className="p2-button p2-button--quiet"
            type="button"
            onClick={reload}
          >
            Try again
          </button>
        </div>
      )}
      {selection && (
        <div className="bucketlist-selection-bar">
          <span role="status">{selected.length} selected</span>
          <button
            type="button"
            className="p2-button"
            disabled={!selected.length || busy}
            onClick={() => void remove(selected)}
          >
            {busy && <LoadingCompass />}
            {busy ? "Removing…" : "Remove selected"}
          </button>
        </div>
      )}
      {loading ? (
        <SavedPlacesSkeleton kind={kind} />
      ) : filtered.length ? (
        <>
          <p className="p2-muted saved-places-count" role="status">
            {filtered.length} {filtered.length === 1 ? "Place" : "Places"}
          </p>
          <SavedPlaces
            rows={filtered}
            kind={kind}
            selection={
              portfolio
                ? undefined
                : {
                    active: Boolean(selection),
                    busy,
                    ids: selection || new Set(),
                    toggle,
                    remove,
                  }
            }
          />
        </>
      ) : (
        !error && (
          <div className="p2-empty">
            <h2>
              {rows.length
                ? "No matching Places"
                : portfolio
                  ? "Unlock destinations to build up your portfolio"
                  : "Your next adventure starts here"}
            </h2>
            {(rows.length > 0 || !portfolio) && (
              <p>
                {rows.length
                  ? "Try a different name, area or category."
                  : "Save a destination while exploring Palawan, then add it to an itinerary."}
              </p>
            )}
            {rows.length ? (
              <button
                className="p2-button"
                onClick={() => {
                  setSearch("");
                  setArea("");
                  setCategory("");
                }}
              >
                Clear filters
              </button>
            ) : (
              <a href="/#palawan-map" className="p2-button">
                Start unlocking
              </a>
            )}
          </div>
        )
      )}
    </>
  );
}
