"use client";

import { useEffect, useId, useRef, useState } from "react";
import originalMap from "@/data/map.json";
import { uploadAdminImage } from "@/lib/admin-image-upload";
import { ContentImage } from "../ui/content-image";
import { useDecision } from "../ui/decision";
import { Modal } from "../ui/modal";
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
        categories={categories}
        onDirty={setAreaDirty}
        onBusy={setAreaBusy}
      />
    </div>
  );
}

function AreaCategoryForm({
  areaId,
  categories,
  onDirty,
  onBusy,
}: { areaId: string; categories: Row[] } & StudioState) {
  const path = `area-categories/${areaId}`;
  const settings = useAdminData(path);
  const [saved, setSaved] = useState<Record<string, AreaCategory>>({});
  const [draft, setDraft] = useState<Record<string, AreaCategory>>({});
  const [photoFor, setPhotoFor] = useState<Row>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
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
    draft[id] ?? base[id] ?? { category_id: id, visible: true, media_id: null };
  function update(
    id: string,
    change: Partial<Pick<AreaCategory, "visible" | "media_id">>,
  ) {
    const next = { ...read(id), ...change };
    const edited = { ...draft };
    const original = base[id];
    if (
      next.visible === (original?.visible ?? true) &&
      next.media_id === (original?.media_id ?? null)
    )
      delete edited[id];
    else edited[id] = next;
    setDraft(edited);
    onDirty(Object.keys(edited).length > 0);
    setStatus("");
  }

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
          <ul className="studio-area-category-list">
            {categories.map((term) => {
              const id = String(term.id);
              const name = String(term.name);
              const value = read(id);
              const defaultId = list(term.taxonomy_media)[0]?.media_id;
              const mediaId = value.media_id || defaultId;
              const photo = mediaId
                ? `/api/media/${mediaId}/`
                : originalMap.categories.find(({ slug }) => slug === term.slug)
                    ?.image;
              return (
                <li key={id} className="studio-area-category">
                  <div className="studio-area-category-photo">
                    {photo && <ContentImage src={photo} sizes="112px" alt="" />}
                  </div>
                  <div className="studio-area-category-details">
                    <strong>{name}</strong>
                    <span>
                      {value.media_id ? "Area photo" : "Default category photo"}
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

export function CategoryPhotoSizeHint({ id }: { id: string }) {
  return (
    <small id={id} className="studio-category-photo-hint">
      Recommended size <strong>1600 × 1200 px</strong> (4:3 landscape). Keep the
      main subject near the center.
    </small>
  );
}

export function CatalogImagePicker({
  name,
  onClose,
  onSelect,
  sizeHint,
}: {
  name: string;
  onClose: () => void;
  onSelect: (id: string) => void;
  sizeHint?: string;
}) {
  const [search, setSearch] = useState("");
  const photoHintId = useId();
  const images = useAdminData(
    `media?visibility=public&search=${encodeURIComponent(search.trim())}`,
  );
  const [uploadStatus, setUploadStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const transfer = useRef<AbortController | null>(null);
  useEffect(() => () => transfer.current?.abort(), []);
  async function upload(file: File) {
    setBusy(true);
    const controller = new AbortController();
    transfer.current = controller;
    try {
      const result = await uploadAdminImage(
        file,
        "public",
        name,
        setUploadStatus,
        controller.signal,
      );
      if (!controller.signal.aborted) onSelect(result.id);
    } catch (e) {
      if (!controller.signal.aborted)
        setUploadStatus(
          e instanceof Error ? e.message : "Could not upload the photo.",
        );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      transfer.current = null;
    }
  }

  return (
    <Modal title={`Photo for ${name}`} onClose={onClose}>
      <div className="studio-category-picker">
        <label>
          Search public photos
          <input
            type="search"
            data-initial-focus
            placeholder="Search by alt text or media ID"
            value={search}
            disabled={busy}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <div className="studio-category-photo-field">
          <label>
            Upload a photo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-describedby={photoHintId}
              disabled={busy}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void upload(file);
              }}
            />
          </label>
          {sizeHint ? (
            <small id={photoHintId} className="studio-category-photo-hint">
              {sizeHint}
            </small>
          ) : (
            <CategoryPhotoSizeHint id={photoHintId} />
          )}
        </div>
        {uploadStatus && <p role="status">{uploadStatus}</p>}
        <LoadState
          loading={images.loading}
          error={images.error}
          retry={images.reload}
        />
        {images.data && !(images.data.data?.length ?? 0) && (
          <p>No public photos found.</p>
        )}
        <div className="studio-category-picker-images">
          {images.data?.data?.map((image) => (
            <button
              type="button"
              key={String(image.id)}
              disabled={busy}
              onClick={() => onSelect(String(image.id))}
            >
              <ContentImage
                src={`/api/media/${image.id}/`}
                sizes="140px"
                alt=""
              />
              <span>{String(image.alt || image.legacy_id || "Photo")}</span>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
