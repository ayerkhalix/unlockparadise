"use client";
import { useEffect, useId, useState, useCallback, useRef } from "react";
import { ValidatedForm } from "./ui/validated-form";
import { useDecision } from "./ui/decision";
import { adminRequest as request } from "./admin/shared";
import { StudioTable } from "./admin/shared";
import { list } from "./admin/shared";
import { uploadAdminImage } from "@/lib/admin-image-upload";
import { AreaCategoryEditor, CategoryPhotoSizeHint } from "./admin/area-category-editor";
type Row = Record<string, unknown>;
type Taxonomy = { areas: Row[]; categories: Row[] };
type TaxonomyKind = keyof Taxonomy | "area-categories";
export function MediaUpload({
  onSaved,
  publicOnly = false,
}: {
  onSaved: () => void;
  publicOnly?: boolean;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const transfer = useRef<AbortController | null>(null);
  useEffect(() => () => transfer.current?.abort(), []);
  return (
    <ValidatedForm
      data-backend="true"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const form = e.currentTarget;
        const file = new FormData(form).get("file");
        if (!(file instanceof File) || file.size > 20 * 1024 * 1024) {
          setMessage("Use an image up to 20 MB.");
          return;
        }
        setBusy(true);
        setMessage("");
        transfer.current = new AbortController();
        try {
          const values = new FormData(form);
          await uploadAdminImage(
            file,
            String(values.get("visibility") || "private"),
            String(values.get("alt") || ""),
            setMessage,
            transfer.current.signal,
          );
          form.reset();
          setMessage("Uploaded and verified.");
          onSaved();
        } catch (error) {
          setMessage(
            error instanceof Error && error.name === "AbortError"
              ? "Upload stopped. Any saved original is kept; select the file again to retry."
              : error instanceof Error
                ? error.message
                : "Upload failed.",
          );
        } finally {
          setBusy(false);
          transfer.current = null;
        }
      }}
    >
      <h2>Upload an image</h2>
      <p>
        JPG, PNG or WebP · maximum 20 MB. Your original is preserved privately;
        website sizes are prepared automatically.
      </p>
      <div className="admin-fields">
        <label>
          Image
          <input
            type="file"
            name="file"
            accept="image/jpeg,image/png,image/webp"
            required
            disabled={busy}
          />
        </label>
        <label>
          Visibility
          <select
            name="visibility"
            defaultValue={publicOnly ? "public" : "private"}
            disabled={publicOnly || busy}
          >
            <option value="private">Member gallery (private)</option>
            <option value="public">Public cover / category image</option>
          </select>
          {publicOnly && (
            <input type="hidden" name="visibility" value="public" />
          )}
        </label>
        <label>
          Alternative text
          <input name="alt" maxLength={1000} disabled={busy} />
        </label>
      </div>
      <button type="submit" disabled={busy}>
        {busy ? "Uploading…" : "Upload image"}
      </button>
      {busy && message !== "Preparing image sizes…" && (
        <button type="button" onClick={() => transfer.current?.abort()}>
          Cancel upload
        </button>
      )}
      <p role="status">{message}</p>
    </ValidatedForm>
  );
}
export function TaxonomyManager({
  onDirty,
  onBusy,
}: {
  onDirty: (dirty: boolean) => void;
  onBusy: (busy: boolean) => void;
}) {
  const { ask, dialog } = useDecision();
  const [kind, setKind] = useState<TaxonomyKind>("categories"),
    [taxonomy, setTaxonomy] = useState<Taxonomy>(),
    [message, setMessage] = useState("");
  const [areaDirty, setAreaDirty] = useState(false);
  const [areaBusy, setAreaBusy] = useState(false);
  const rows = kind === "area-categories" ? [] : list(taxonomy?.[kind]);
  const [editing, setEditing] = useState<Row>();
  const [saving, setSaving] = useState(false);
  const [tile, setTile] = useState("");
  const categoryPhotoHintId = useId();
  const [media, setMedia] = useState<Row[]>([]);
  const [mediaSearch, setMediaSearch] = useState("");
  const originalTile = String(list(editing?.taxonomy_media)[0]?.media_id || "");
  useEffect(() => {
    if (!editing || kind !== "categories") return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      void request(
        `media?visibility=public&search=${encodeURIComponent(mediaSearch)}`,
        "GET",
        undefined,
        abort.signal,
      )
        .then((result) => {
          if (!abort.signal.aborted)
            setMedia(
              list(result.data).filter(
                (image) =>
                  image.bucket === "destination-public" &&
                  ["ready", "legacy"].includes(String(image.status)),
              ),
            );
        })
        .catch((error) => {
          if (!abort.signal.aborted) setMessage(error.message);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [editing, kind, mediaSearch]);
  const load = useCallback(
    () => request<Taxonomy>("taxonomy").then(setTaxonomy),
    [],
  );
  useEffect(() => {
    void load().catch((error) => setMessage(error.message));
  }, [load]);
  const picker = (
    <label>
      Manage
      <select
        value={kind}
        disabled={saving || areaBusy}
        onChange={async (event) => {
          const next = event.target.value as TaxonomyKind;
          if (areaDirty && !(await ask("Discard unsaved category changes?")))
            return;
          setAreaDirty(false);
          onDirty(false);
          setEditing(undefined);
          setMessage("");
          setKind(next);
        }}
      >
        <option value="categories">Categories</option>
        <option value="area-categories">Categories by area</option>
        <option value="areas">Areas</option>
      </select>
    </label>
  );
  if (kind === "area-categories") {
    return (
      <section className="studio-taxonomy">
        {dialog}
        {picker}
        {taxonomy ? (
          <AreaCategoryEditor
            areas={taxonomy.areas}
            categories={taxonomy.categories}
            onDirty={(value) => {
              setAreaDirty(value);
              onDirty(value);
            }}
            onBusy={(value) => {
              setAreaBusy(value);
              onBusy(value);
            }}
          />
        ) : (
          <p role="status">{message || "Loading categories…"}</p>
        )}
      </section>
    );
  }
  return (
    <section className="studio-taxonomy">
      {dialog}
      {picker}
      {!taxonomy && !message && <p role="status">Loading categories…</p>}
      <StudioTable
        caption="Areas and categories"
        columns={[
          { label: "Name", render: (r) => String(r.name) },
          { label: "Slug", render: (r) => String(r.slug) },
          { label: "Description", render: (r) => String(r.description) },
          {
            label: "Actions",
            render: (row) => (
              <div className="admin-actions">
                <button
                  disabled={saving}
                  onClick={() => {
                    setEditing(row);
                    setTile(
                      String(list(row.taxonomy_media)[0]?.media_id || ""),
                    );
                    setMediaSearch("");
                    setMedia([]);
                    setMessage("");
                  }}
                >
                  Edit
                </button>
                <button
                  onClick={async () => {
                    if (
                      !(await ask(
                        "Delete this taxonomy? Referenced terms cannot be deleted.",
                      ))
                    )
                      return;
                    try {
                      await request(kind + "/" + row.id, "DELETE");
                      await load();
                    } catch (e) {
                      setMessage(
                        e instanceof Error ? e.message : "Could not delete.",
                      );
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            ),
          },
        ]}
        rows={rows}
      />
      {editing && (
        <ValidatedForm
          key={String(editing.id)}
          onSubmit={async (event) => {
            event.preventDefault();
            if (saving) return;
            setSaving(true);
            onBusy(true);
            setMessage("");
            const data = new FormData(event.currentTarget);
            const coordinate = (key: string) => {
              const value = String(data.get(key) || "").trim();
              return value ? Number(value) : null;
            };
            try {
              await request(kind + "/" + editing.id, "PATCH", {
                name: String(data.get("name") || "").trim(),
                description: String(data.get("description") || ""),
                display_order: Number(data.get("display_order") || 0),
                ...(kind === "areas"
                  ? {
                      latitude: coordinate("latitude"),
                      longitude: coordinate("longitude"),
                      visible: data.has("visible"),
                    }
                  : tile !== originalTile
                    ? { tile_media_id: tile || null }
                    : {}),
              });
              await load();
              setEditing(undefined);
              setMessage("Changes saved.");
            } catch (error) {
              setMessage(
                error instanceof Error ? error.message : "Could not save.",
              );
            } finally {
              setSaving(false);
              onBusy(false);
            }
          }}
        >
          <h3>Edit {String(editing.name)}</h3>
          <div className="admin-fields">
            <label>
              Name
              <input
                name="name"
                maxLength={100}
                defaultValue={String(editing.name)}
                required
              />
            </label>
            <label>
              Display order
              <input
                name="display_order"
                type="number"
                step="1"
                defaultValue={String(editing.display_order ?? 0)}
              />
            </label>
          </div>
          <label>
            Description
            <textarea
              name="description"
              maxLength={10000}
              defaultValue={String(editing.description || "")}
            />
          </label>
          {kind === "areas" ? (
            <div className="admin-fields">
              <label>
                Latitude
                <input
                  name="latitude"
                  type="number"
                  step="any"
                  min="-90"
                  max="90"
                  defaultValue={String(editing.latitude ?? "")}
                />
              </label>
              <label>
                Longitude
                <input
                  name="longitude"
                  type="number"
                  step="any"
                  min="-180"
                  max="180"
                  defaultValue={String(editing.longitude ?? "")}
                />
              </label>
              <label>
                <input
                  name="visible"
                  type="checkbox"
                  defaultChecked={!!editing.visible}
                />{" "}
                Show map pin
              </label>
            </div>
          ) : (
            <div className="admin-fields">
              <label>
                Find a public image
                <input
                  value={mediaSearch}
                  onChange={(event) => setMediaSearch(event.target.value)}
                  placeholder="Search by alt text or media ID"
                />
              </label>
              <div className="studio-category-photo-field">
                <label>
                  Category tile image
                  <select
                    value={tile}
                    aria-describedby={categoryPhotoHintId}
                    onChange={(event) => setTile(event.target.value)}
                  >
                    <option value="">Use default image</option>
                    {!!tile && !media.some((image) => image.id === tile) && (
                      <option value={tile}>Selected image</option>
                    )}
                    {media.map((image) => (
                      <option key={String(image.id)} value={String(image.id)}>
                        {String(image.alt || image.legacy_id || image.id)}
                      </option>
                    ))}
                  </select>
                </label>
                <CategoryPhotoSizeHint id={categoryPhotoHintId} />
              </div>
            </div>
          )}
          <div className="p2-actions">
            <button type="submit" className="admin-primary" disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditing(undefined)}
            >
              Cancel
            </button>
          </div>
        </ValidatedForm>
      )}
      <ValidatedForm
        data-backend="true"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          try {
            if (saving) return;
            setSaving(true);
            onBusy(true);
            const values = new FormData(form);
            await request(kind, "POST", {
              ...Object.fromEntries(values),
              display_order: Number(values.get("display_order") || 0),
            });
            form.reset();
            await load();
            setMessage("Created.");
          } catch (error) {
            setMessage(
              error instanceof Error ? error.message : "Please try again.",
            );
          } finally {
            setSaving(false);
            onBusy(false);
          }
        }}
      >
        <label>
          Name
          <input name="name" required />
        </label>
        <label>
          Slug
          <input name="slug" pattern="[a-z0-9-]+" required />
        </label>
        <label>
          Description
          <textarea className="resize-none" name="description" />
        </label>
        <label>
          Display order
          <input name="display_order" type="number" defaultValue={0} />
        </label>
        <button type="submit" disabled={saving}>
          Create {kind === "areas" ? "area" : "category"}
        </button>
      </ValidatedForm>
      <p role="status">{message}</p>
    </section>
  );
}
