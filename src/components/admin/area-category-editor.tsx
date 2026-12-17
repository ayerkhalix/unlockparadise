"use client";

import { useState } from "react";
import { optsIntoCategories } from "@/lib/category-display";
import { ContentImage } from "../ui/content-image";
import { useDecision } from "../ui/decision";
import { CatalogImagePicker } from "./catalog-image-picker";
import {
  adminRequest,
  list,
  LoadState,
  useAdminData,
  type Row,
} from "./shared";

type AreaCategory = {
  category_id: string;
  visible: boolean;
  media_id: string | null;
};

type StudioState = {
  onDirty: (dirty: boolean) => void;
  onBusy: (busy: boolean) => void;
};

export function AreaCategoryEditor({
  areas,
  categories,
  onDirty,
  onBusy,
}: {
  areas: Row[];
  categories: Row[];
} & StudioState) {
  const [selectedArea, setSelectedArea] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const { ask, dialog } = useDecision();
  const area = areas.find(({ id }) => id === selectedArea) ?? areas[0];
  function setAreaDirty(value: boolean) {
    setDirty(value);
    onDirty(value);
  }
  function setAreaBusy(value: boolean) {
    setBusy(value);
    onBusy(value);
  }
  if (!area) return <p>No areas available. Create an area first.</p>;
  return (
    <div className="studio-area-categories">
      {dialog}
      <label>
        Area
        <select
          value={String(area.id)}
          disabled={busy}
          onChange={async (event) => {
            const next = event.target.value;
            if (dirty && !(await ask("Discard unsaved category changes?")))
              return;
            setAreaDirty(false);
            setSelectedArea(next);
          }}
        >
          {areas.map(({ id, name }) => (
            <option key={String(id)} value={String(id)}>
              {String(name)}
            </option>
          ))}
        </select>
      </label>
      <AreaCategoryForm
        key={String(area.id)}
        areaId={String(area.id)}
        area={area}
        categories={categories}
        onDirty={setAreaDirty}
        onBusy={setAreaBusy}
      />
    </div>
  );
}
function AreaCategoryForm({
  areaId,
  area,
  categories,
  onDirty,
  onBusy,
}: { areaId: string; area: Row; categories: Row[] } & StudioState) {
  const path = `area-categories/${areaId}`;
  const settings = useAdminData(path);
  const [saved, setSaved] = useState<Record<string, AreaCategory>>({});
  const [draft, setDraft] = useState<Record<string, AreaCategory>>({});
  const [photoFor, setPhotoFor] = useState<Row>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const defaultVisible = !optsIntoCategories(area);
  const counts =
    (
      settings.data?.availability as
        Record<string, Record<string, number>> | undefined
    )?.[String(area.slug)] ?? {};
  const base = {
    ...Object.fromEntries(
      (settings.data?.data ?? []).map((row) => [
        String(row.category_id),
        {
          category_id: String(row.category_id),
          visible: row.visible !== false,
          media_id: typeof row.media_id === "string" ? row.media_id : null,
        },
      ]),
    ),
    ...saved,
  };
  const read = (id: string): AreaCategory =>
    draft[id] ??
    base[id] ?? { category_id: id, visible: defaultVisible, media_id: null };
  function update(
    id: string,
    change: Partial<Pick<AreaCategory, "visible" | "media_id">>,
  ) {
    const next = { ...read(id), ...change };
    const edited = { ...draft };
    const original = base[id];
    if (
      next.visible === (original?.visible ?? defaultVisible) &&
      next.media_id === (original?.media_id ?? null)
    )
      delete edited[id];
    else edited[id] = next;
    setDraft(edited);
    onDirty(Object.keys(edited).length > 0);
    setStatus("");
  }

  const preview = categories.filter(
    (term) => read(String(term.id)).visible && counts[String(term.slug)] > 0,
  );
  async function save() {
    if (saving) return;
    setError("");
    setStatus("");
    setSaving(true);
    onBusy(true);
    try {
      const result = await adminRequest<{ data: AreaCategory[] }>(
        path,
        "PATCH",
        Object.values(draft),
      );
      setSaved({
        ...saved,
        ...Object.fromEntries(result.data.map((row) => [row.category_id, row])),
      });
      setDraft({});
      onDirty(false);
      setStatus("Area categories saved.");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not save area categories.",
      );
    } finally {
      setSaving(false);
      onBusy(false);
    }
  }

  return (
    <>
      <LoadState
        loading={settings.loading}
        error={settings.error}
        retry={settings.reload}
      />
      {settings.data && (
        <>
          <p>
            Visible categories appear when the area has published destinations
            in them.
          </p>
          <details className="studio-category-preview">
            <summary>
              Preview {String(area.name)} · {preview.length} visible{" "}
              {preview.length === 1 ? "category" : "categories"}
            </summary>
            {!preview.length && (
              <p>
                We’re still exploring this area. New destinations will be added
                soon.
              </p>
            )}
            <div className="studio-preview-rail">
              {Array.from(
                { length: Math.ceil(preview.length / 6) },
                (_, page) => (
                  <div key={page}>
                    {preview.slice(page * 6, page * 6 + 6).map((term) => {
                      const id = String(term.id),
                        photo =
                          read(id).media_id ||
                          list(term.taxonomy_media)[0]?.media_id;
                      return (
                        <div className="studio-preview-tile" key={id}>
                          {!!photo && (
                            <ContentImage
                              src={`/api/media/${photo}/`}
                              sizes="180px"
                              alt=""
                            />
                          )}
                          <span>{String(term.name)}</span>
                        </div>
                      );
                    })}
                  </div>
                ),
              )}
            </div>
            {preview.length > 6 && <p>Swipe to see more categories.</p>}
          </details>
          <ul className="studio-area-category-list">
            {categories.map((term) => {
              const id = String(term.id);
              const name = String(term.name);
              const value = read(id);
              const defaultId = list(term.taxonomy_media)[0]?.media_id;
              const mediaId = value.media_id || defaultId;
              const photo = mediaId ? `/api/media/${mediaId}/` : undefined;
              return (
                <li key={id} className="studio-area-category">
                  <div className="studio-area-category-photo">
                    {photo && <ContentImage src={photo} sizes="112px" alt="" />}
                  </div>
                  <div className="studio-area-category-details">
                    <strong>{name}</strong>
                    <span>{counts[String(term.slug)] ?? 0} published</span>
                    <span>
                      {value.media_id
                        ? "Area photo"
                        : defaultId
                          ? "Default category photo"
                          : "No photo selected"}
                    </span>
                  </div>
                  <label className="studio-area-category-visibility">
                    <input
                      aria-label={`Show ${name} in this area`}
                      type="checkbox"
                      checked={value.visible}
                      disabled={saving}
                      onChange={(event) =>
                        update(id, { visible: event.target.checked })
                      }
                    />
                    Show in area
                  </label>
                  <div className="admin-actions">
                    <button
                      type="button"
                      aria-label={`Choose photo for ${name}`}
                      onClick={() => setPhotoFor(term)}
                      disabled={saving}
                    >
                      Choose photo
                    </button>
                    {value.media_id && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => update(id, { media_id: null })}
                      >
                        Use default
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className="admin-primary"
            disabled={saving || !Object.keys(draft).length}
            onClick={() => void save()}
          >
            {saving ? "Saving…" : "Save area categories"}
          </button>
        </>
      )}
      {error && (
        <p className="studio-error" role="alert">
          {error}
        </p>
      )}
      {status && <p role="status">{status}</p>}
      {photoFor && (
        <CatalogImagePicker
          name={String(photoFor.name)}
          onClose={() => setPhotoFor(undefined)}
          onSelect={(mediaId) => {
            update(String(photoFor.id), { media_id: mediaId });
            setPhotoFor(undefined);
          }}
        />
      )}
    </>
  );
}
