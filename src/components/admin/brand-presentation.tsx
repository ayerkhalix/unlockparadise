"use client";

import { useState } from "react";
import { ContentImage } from "../ui/content-image";
import { Modal } from "../ui/modal";
import { useDecision } from "../ui/decision";
import { CatalogImagePicker } from "./catalog-image-picker";
import { adminRequest, type Row } from "./shared";

export function BrandPresentation({
  brand,
  onClose,
  onSave,
  onBusyChange,
}: {
  brand: Row;
  onClose: () => void;
  onSave: (brand: Row) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const name = String(brand.name);
  const initialImage = brand.image_media_id
    ? String(brand.image_media_id)
    : null;
  const initialLabel = brand.display_label ? String(brand.display_label) : null;
  const [mediaId, setMediaId] = useState(initialImage);
  const [label, setLabel] = useState(initialLabel ?? "");
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { ask, dialog } = useDecision();
  const displayLabel = label.trim() || null;
  const changed = mediaId !== initialImage || displayLabel !== initialLabel;

  async function close() {
    if (busy) return;
    if (changed && !(await ask("Discard unsaved brand changes?"))) return;
    onClose();
  }

  async function save() {
    setBusy(true);
    onBusyChange(true);
    setError("");
    try {
      const { data } = await adminRequest<{ data: Row }>(
        "catalog-options",
        "PATCH",
        {
          kind: "brand",
          id: brand.id,
          image_media_id: mediaId,
          display_label: displayLabel,
          expected_image_media_id: initialImage,
          expected_display_label: initialLabel,
        },
      );
      onSave(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the brand.");
    } finally {
      onBusyChange(false);
      setBusy(false);
    }
  }

  return (
    <>
      <Modal title="Edit brand presentation" onClose={() => void close()}>
        <div className="studio-brand-presentation">
          <p className="p2-muted">
            {name} · Shown across collections from this brand.
          </p>
          <div className="studio-brand-photo">
            {mediaId ? (
              <ContentImage
                src={"/api/media/" + mediaId + "/"}
                alt={name}
                sizes="240px"
              />
            ) : (
              <span>No brand image selected</span>
            )}
          </div>
          <div className="p2-actions">
            <button
              type="button"
              className="p2-button p2-button--quiet"
              disabled={busy}
              onClick={() => setPicker(true)}
            >
              {mediaId ? "Change image" : "Choose image"}
            </button>
            {mediaId && (
              <button
                type="button"
                className="p2-button p2-button--quiet"
                disabled={busy}
                onClick={() => setMediaId(null)}
              >
                Clear image
              </button>
            )}
          </div>
          <label>
            Brand label (optional)
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={80}
              disabled={busy}
              placeholder={name}
            />
            <small>
              Leave blank to show just the image. Without an image, the brand
              name appears.
            </small>
          </label>
          {error && (
            <p className="p2-error" role="alert">
              {error}
            </p>
          )}
          <button
            type="button"
            className="p2-button"
            disabled={busy || !changed}
            onClick={() => void save()}
          >
            {busy ? "Saving…" : "Save brand"}
          </button>
        </div>
      </Modal>
      {picker && (
        <CatalogImagePicker
          name={name}
          readyOnly
          sizeHint="A transparent PNG or WebP at least 640 px wide works well. The whole image stays visible."
          onClose={() => setPicker(false)}
          onSelect={(id) => {
            setMediaId(id);
            setPicker(false);
          }}
        />
      )}
      {dialog}
    </>
  );
}
