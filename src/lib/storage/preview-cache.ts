// Only opaque, derived public covers belong here. The caller must first check
// publication, the current cover and its focal point on every request.
export function previewCache(limitBytes: number) {
  const images = new Map<string, Uint8Array<ArrayBuffer>>();
  const pending = new Map<string, Promise<Uint8Array<ArrayBuffer> | null>>();
  let bytes = 0;
  return function read(
    key: string,
    load: () => Promise<Uint8Array<ArrayBuffer> | null>,
  ) {
    const hit = images.get(key);
    if (hit) {
      images.delete(key);
      images.set(key, hit);
      return Promise.resolve(hit);
    }
    const existing = pending.get(key);
    if (existing) return existing;
    const task = load()
      .then((image) => {
        if (!image?.byteLength || image.byteLength > limitBytes) return image;
        for (const [oldest, entry] of images) {
          if (bytes + image.byteLength <= limitBytes) break;
          bytes -= entry.byteLength;
          images.delete(oldest);
        }
        bytes += image.byteLength;
        images.set(key, image);
        return image;
      })
      .finally(() => pending.delete(key));
    pending.set(key, task);
    return task;
  };
}
