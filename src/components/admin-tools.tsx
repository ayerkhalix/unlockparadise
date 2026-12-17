"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import { ValidatedForm } from "./ui/validated-form";
import { useDecision } from "./ui/decision";
import { adminRequest as request } from "./admin/shared";
import { StudioTable } from "./admin/shared";
import { list } from "./admin/shared";
import { uploadAdminImage } from "@/lib/admin-image-upload";
import { AreaCameraEditor } from "./admin/area-camera-editor";
import { AreaCategoryEditor } from "./admin/area-category-editor";
import { CatalogImagePicker, CatalogPhotoUpload } from "./admin/catalog-image-picker";
import { ContentImage } from "./ui/content-image";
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
  const [dirty, setDirty] = useState(false);
  const [areaBusy, setAreaBusy] = useState(false);
  const rows = kind === "area-categories" ? [] : list(taxonomy?.[kind]);
  const [editing, setEditing] = useState<Row>();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [tile, setTile] = useState("");
  const originalTile = String(list(editing?.taxonomy_media)[0]?.media_id || "");
  const busy = saving || uploading || areaBusy;
  useEffect(() => {
    if (!dirty && !uploading) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, uploading]);
  function markDirty(value: boolean) {
    setDirty(value);
    onDirty(value);
  }
  function selectTile(id: string) {
    setTile(id);
    markDirty(true);
  }
  async function leaveEdit() {
    if (dirty && !(await ask("Discard unsaved changes?"))) return false;
    markDirty(false);
    setEditing(undefined);
    return true;
  }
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
        disabled={busy}
        onChange={async (event) => {
          const next = event.target.value as TaxonomyKind;
          if (!(await leaveEdit())) return;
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
            onDirty={markDirty}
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
      {kind === "areas" && (
        <div className="admin-actions">
          <button
            type="button"
            className="admin-primary"
            disabled={busy || !!editing}
            onClick={() => {
              setEditing({ name: "", visible: true });
              setMessage("");
            }}
          >
            Add new area
          </button>
        </div>
      )}
      {!(kind === "areas" && editing) && (
        <StudioTable
          caption="Areas and categories"
          columns={[
            { label: "Name", render: (r) => String(r.name) },
            { label: "Slug", render: (r) => String(r.slug) },
            {
              label: kind === "areas" ? "Map pin" : "Description",
              render: (r) =>
                kind === "areas"
                  ? r.visible && r.latitude != null
                    ? "Visible · Zoom " + String(r.map_zoom ?? 13)
                    : "Hidden"
                  : String(r.description),
            },
            {
              label: "Actions",
              render: (row) => (
                <div className="admin-actions">
                  <button
                    disabled={busy || editing?.id === row.id}
                    onClick={async () => {
                      if (!(await leaveEdit())) return;
                      setEditing(row);
                      setTile(
                        String(list(row.taxonomy_media)[0]?.media_id || ""),
                      );
                      setMessage("");
                    }}
                  >
                    Edit
                  </button>
                  <button
                    disabled={busy}
                    onClick={async () => {
                      if (
                        !(await ask(
                          "Delete this taxonomy? Referenced terms cannot be deleted.",
                        ))
                      )
                        return;
                      if (editing?.id === row.id && !(await leaveEdit()))
                        return;
                      setSaving(true);
                      onBusy(true);
                      try {
                        await request(kind + "/" + row.id, "DELETE");
                        await load();
                      } catch (e) {
                        setMessage(
                          e instanceof Error ? e.message : "Could not delete.",
                        );
                      } finally {
                        setSaving(false);
                        onBusy(false);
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
      )}
      {editing && (
        <ValidatedForm
          key={String(editing.id)}
          onChange={() => markDirty(true)}
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            setSaving(true);
            onBusy(true);
            setMessage("");
            const data = new FormData(event.currentTarget);
            const coordinate = (key: string) => {
              const value = String(data.get(key) || "").trim();
              return value ? Number(value) : null;
            };
            try {
              await request(
                editing.id ? kind + "/" + editing.id : kind,
                editing.id ? "PATCH" : "POST",
                {
                  ...(!editing.id
                    ? { slug: String(data.get("slug") || "").trim() }
                    : {}),
                  name: String(data.get("name") || "").trim(),
                  description: String(data.get("description") || ""),
                  display_order: Number(data.get("display_order") || 0),
                  ...(kind === "areas"
                    ? {
                        map_zoom: Number(data.get("map_zoom")),
                        latitude: coordinate("latitude"),
                        longitude: coordinate("longitude"),
                        visible: data.has("visible"),
                      }
                    : tile !== originalTile
                      ? { tile_media_id: tile || null }
                      : {}),
                },
              );
              setEditing(undefined);
              markDirty(false);
              setMessage("Changes saved.");
              await load();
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
          <h3>
            {editing.id ? "Edit " + String(editing.name) : "Add new area"}
          </h3>
          {!editing.id && (
            <>
              <p>
                New areas start with no categories. Choose them under Categories
                by area after saving.
              </p>
              <label>
                Slug
                <input
                  name="slug"
                  maxLength={100}
                  pattern={"[a-z0-9\\-]+"}
                  required
                  placeholder="san-vicente"
                />
              </label>
            </>
          )}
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
            <AreaCameraEditor area={editing} onChange={() => markDirty(true)} />
          ) : (
            <div className="studio-category-photo-field">
              <strong>Category tile image</strong>
              {tile ? (
                <div className="studio-area-category-photo studio-editor-photo">
                  <ContentImage
                    src={`/api/media/${tile}/`}
                    sizes="112px"
                    alt="Category tile preview"
                  />
                </div>
              ) : (
                <small>No image selected</small>
              )}
              <CatalogPhotoUpload
                name={String(editing.name)}
                label="Upload category image"
                disabled={busy}
                onBusy={(value) => {
                  setUploading(value);
                  onBusy(value);
                }}
                onSelect={selectTile}
              />
              <div className="admin-actions">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPickingPhoto(true)}
                >
                  Choose photo from Media
                </button>
                {tile && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => selectTile("")}
                  >
                    Remove category image
                  </button>
                )}
              </div>
            </div>
          )}
          <div className="p2-actions">
            <button type="submit" className="admin-primary" disabled={busy}>
              {saving ? "Saving…" : editing.id ? "Save changes" : "Create area"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void leaveEdit()}
            >
              Cancel
            </button>
          </div>
        </ValidatedForm>
      )}
      {editing && pickingPhoto && (
        <CatalogImagePicker
          name={String(editing.name)}
          allowUpload={false}
          onClose={() => setPickingPhoto(false)}
          onSelect={(id) => {
            selectTile(id);
            setPickingPhoto(false);
          }}
        />
      )}
      {kind === "categories" && !editing && (
        <ValidatedForm
          data-backend="true"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            if (busy) return;
            try {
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
            <input name="slug" pattern={"[a-z0-9\\-]+"} required />
          </label>
          <label>
            Description
            <textarea className="resize-none" name="description" />
          </label>
          <label>
            Display order
            <input name="display_order" type="number" defaultValue={0} />
          </label>
          <button type="submit" disabled={busy}>
            Create category
          </button>
        </ValidatedForm>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
