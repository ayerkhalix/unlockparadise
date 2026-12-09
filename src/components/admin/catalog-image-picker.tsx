"use client";

import { useEffect, useId, useRef, useState } from "react";
import { uploadAdminImage } from "@/lib/admin-image-upload";
import { ContentImage } from "../ui/content-image";
import { Modal } from "../ui/modal";
import { LoadState, useAdminData } from "./shared";

export function CategoryPhotoSizeHint({ id }: { id: string }) {
  return (
    <small id={id} className="studio-category-photo-hint">
      Recommended size <strong>1600 × 1200 px</strong> (4:3 landscape). Keep the
      main subject near the center.
    </small>
  );
}

export function CatalogPhotoUpload({
  name,
  label = "Upload a photo",
  sizeHint,
  disabled,
  onBusy,
  onSelect,
}: {
  name: string;
  label?: string;
  sizeHint?: string;
  disabled?: boolean;
  onBusy: (value: boolean) => void;
  onSelect: (id: string) => void;
}) {
  const hintId = useId();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const transfer = useRef<AbortController | null>(null);
  useEffect(() => () => transfer.current?.abort(), []);

  async function upload(file: File) {
    if (transfer.current) return;
    const controller = new AbortController();
    transfer.current = controller;
    setError("");
    setStatus("");
    onBusy(true);
    try {
      const result = await uploadAdminImage(
        file,
        "public",
        name,
        setStatus,
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setStatus("Photo selected.");
        onSelect(result.id);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setStatus("");
        setError(
          error instanceof Error
            ? error.message
            : "Could not upload the photo.",
        );
      }
    } finally {
      transfer.current = null;
      if (!controller.signal.aborted) onBusy(false);
    }
  }

  return (
    <div className="studio-category-photo-field">
      <label>
        {label}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-describedby={hintId}
          disabled={disabled}
          onChange={(event) => {
            event.stopPropagation();
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void upload(file);
          }}
        />
      </label>
      {sizeHint ? (
        <small id={hintId} className="studio-category-photo-hint">
          {sizeHint}
        </small>
      ) : (
        <CategoryPhotoSizeHint id={hintId} />
      )}
      {status && <p role="status">{status}</p>}
      {error && (
        <p className="studio-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function CatalogImagePicker({
  name,
  title = `Photo for ${name}`,
  onClose,
  onSelect,
  sizeHint,
  visibility = "public",
  readyOnly = false,
  allowUpload = true,
  excluded = [],
}: {
  name: string;
  title?: string;
  onClose: () => void;
  onSelect: (id: string, description: string) => void;
  sizeHint?: string;
  visibility?: "public" | "destination";
  readyOnly?: boolean;
  allowUpload?: boolean;
  excluded?: string[];
}) {
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const pageSize = 25;
  const query = new URLSearchParams({ visibility, offset: String(offset) });
  if (search.trim()) query.set("search", search.trim());
  if (readyOnly) query.set("status", "ready");
  const images = useAdminData(`media?${query}`);
  const rows = images.data?.data ?? [];
  const choices = rows.filter((image) => !excluded.includes(String(image.id)));

  return (
    <Modal title={title} onClose={onClose}>
      <div className="studio-category-picker">
        <label>
          Search photos
          <input
            type="search"
            data-initial-focus
            placeholder="Search by photo description"
            value={search}
            disabled={busy}
            onChange={(event) => {
              setSearch(event.target.value);
              setOffset(0);
            }}
          />
        </label>
        {allowUpload && (
          <CatalogPhotoUpload
            name={name}
            disabled={busy}
            onBusy={setBusy}
            onSelect={(id) => onSelect(id, name)}
            sizeHint={sizeHint}
          />
        )}
        <LoadState
          loading={images.loading}
          error={images.error}
          retry={images.reload}
        />
        {images.data && !choices.length && (
          <p>No matching photos on this page.</p>
        )}
        <div className="studio-category-picker-images">
          {choices.map((image) => {
            const id = String(image.id);
            const description = String(
              image.alt ||
                (image.metadata as { title?: string } | null)?.title ||
                "Photo",
            );
            return (
              <button
                type="button"
                key={id}
                disabled={busy}
                onClick={() => onSelect(id, description)}
              >
                <ContentImage src={`/api/media/${id}/`} sizes="140px" alt="" />
                <span>{description}</span>
              </button>
            );
          })}
        </div>
        {images.data && (offset > 0 || (images.data.count ?? 0) > pageSize) && (
          <div className="admin-actions" aria-label="Photo library pages">
            <button
              type="button"
              disabled={busy || offset === 0}
              onClick={() => setOffset(offset - pageSize)}
            >
              Previous photos
            </button>
            <button
              type="button"
              disabled={
                busy || offset + rows.length >= (images.data.count ?? 0)
              }
              onClick={() => setOffset(offset + pageSize)}
            >
              Next photos
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
