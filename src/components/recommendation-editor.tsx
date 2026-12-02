"use client";
import { SearchInput } from "./ui/search-input";
import { useEffect, useState } from "react";
import { requestJSON } from "@/lib/client-api";
type Choice = { id: string; title: string; slug: string; status: string };
type Recommendation = { place_id: string; type: string; place: Choice };
export function RecommendationEditor({
  placeId,
  onDirtyChange,
  onBusyChange,
  disabled = false,
}: {
  placeId?: string;
  onDirtyChange?: (dirty: boolean) => void;
  onBusyChange?: (busy: boolean) => void;
  disabled?: boolean;
}) {
  const [rows, setRows] = useState<Recommendation[]>([]),
    [search, setSearch] = useState(""),
    [choices, setChoices] = useState<Choice[]>([]),
    [loading, setLoading] = useState(!!placeId),
    [searching, setSearching] = useState(false),
    [changed, setChanged] = useState(false),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!placeId) return;
    let live = true;
    requestJSON<{ data: Recommendation[]; workingDraft?: boolean }>(
      `/api/admin/recommendations/${placeId}/`,
    )
      .then((r) => {
        if (live) {
          setRows(r.data);
          setChanged(!!r.workingDraft);
          setError("");
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [placeId, retry]);
  useEffect(() => {
    onBusyChange?.(loading);
  }, [loading, onBusyChange]);
  const mark = () => {
    setChanged(true);
    onDirtyChange?.(true);
  };
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      if (!search.trim()) {
        setChoices([]);
        return;
      }
      setSearching(true);
      requestJSON<{ data: Choice[] }>(
        `/api/admin/places/?status=publish&search=${encodeURIComponent(search)}`,
        "GET",
        undefined,
        controller.signal,
      )
        .then((r) => setChoices(r.data.filter((p) => p.id !== placeId)))
        .catch((e) => {
          if (e.name !== "AbortError") setError(e.message);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, placeId]);
  const reorder = (i: number, d: number) => {
    const next = [...rows];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setRows(next);
    mark();
  };
  return (
    <section className="p2-admin-recommendations">
      <h2>Destinations nearby</h2>
      <p>
        Link to other published destinations on Unlock Paradise. These appear
        after the nearby places, in the order you choose.
      </p>
      {loading ? (
        <p role="status">Loading recommendations…</p>
      ) : (
        <>
          <fieldset disabled={disabled} className="p2-fieldset">
            {changed && (
              <input
                type="hidden"
                name="recommendations"
                value={JSON.stringify(
                  rows.map(({ place_id, type }) => ({ place_id, type })),
                )}
              />
            )}
            <label>
              Find a published Place
              <SearchInput
                label="Find a published Place"
                value={search}
                onValueChange={setSearch}
                placeholder=""
              />
            </label>
            {searching ? (
              <p role="status">Searching…</p>
            ) : (
              search && (
                <ul>
                  {choices
                    .filter((p) => !rows.some((r) => r.place_id === p.id))
                    .map((p) => (
                      <li key={p.id}>
                        {p.title}{" "}
                        <button
                          type="button"
                          disabled={rows.length >= 12}
                          onClick={() => {
                            setRows([
                              ...rows,
                              { place_id: p.id, type: "", place: p },
                            ]);
                            setSearch("");
                            mark();
                          }}
                        >
                          Add recommendation
                        </button>
                      </li>
                    ))}
                  {choices.length === 0 && (
                    <li>No matching published Places.</li>
                  )}
                </ul>
              )
            )}
            <ol>
              {rows.map((r, i) => (
                <li key={r.place_id}>
                  <strong>{r.place.title}</strong>
                  <label>
                    Recommendation label (optional)
                    <input
                      maxLength={80}
                      value={r.type}
                      onChange={(e) => {
                        mark();
                        setRows(
                          rows.map((v, n) =>
                            n === i ? { ...v, type: e.target.value } : v,
                          ),
                        );
                      }}
                    />
                  </label>
                  <div className="p2-actions">
                    <button
                      type="button"
                      disabled={!i}
                      aria-label={`Move ${r.place.title} up`}
                      onClick={() => reorder(i, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={i === rows.length - 1}
                      aria-label={`Move ${r.place.title} down`}
                      onClick={() => reorder(i, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRows(rows.filter((_, n) => n !== i));
                        mark();
                      }}
                    >
                      Remove
                    </button>
                    <a
                      href={`/place/${r.place.slug}/`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Preview Place ↗
                    </a>
                  </div>
                </li>
              ))}
            </ol>
            {!rows.length && (
              <p>
                No recommendations selected. The public section will be omitted.
              </p>
            )}
          </fieldset>
        </>
      )}
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setRetry(retry + 1);
            }}
          >
            Reload recommendations
          </button>
        </div>
      )}
    </section>
  );
}
