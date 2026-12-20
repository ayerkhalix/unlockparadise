import assert from "node:assert/strict";
import { test } from "node:test";
import { galleryFiles, galleryRequest } from "../../src/lib/storage/gallery";
import { previewCache } from "../../src/lib/storage/preview-cache";

const id = "10000000-0000-4000-8000-000000000581";
test("gallery requests are bounded and permit only supported image sizes", () => {
  const request = { ids: [id, id].join(","), width: "640", full_width: "1920" };
  assert.deepEqual(galleryRequest.parse(request), {
    ids: [id],
    width: 640,
    full_width: 1920,
  });
  for (const patch of [
    { ids: "x" },
    { width: 3000 },
    { full_width: -1 },
    { ids: Array(25).fill(id).join(",") },
  ])
    assert.equal(
      galleryRequest.safeParse({ ...request, ...patch }).success,
      false,
    );
});

test("gallery selects ready same-bucket files and omits profiles and archive files", () => {
  const photo = {
    id,
    bucket: "destination-private",
    object_path: "original",
    width: 2000,
    status: "ready",
    mime_type: "image/jpeg",
  };
  const row = {
    ...photo,
    media_files: [
      {
        ...photo,
        width: 640,
        object_path: "other",
        bucket: "destination-public",
      },
      { ...photo, width: 640, object_path: "archive", bucket: "media-archive" },
      {
        ...photo,
        width: 1080,
        object_path: "prepared",
        mime_type: "image/webp",
      },
    ],
  };
  const result = galleryFiles(
    [row, { ...row, status: "pending" }, { ...row, bucket: "profile-private" }],
    [640, 640, 1920],
    false,
  );
  assert.deepEqual(
    result.map(({ path, width }) => [path, width]),
    [
      ["prepared", 640],
      ["original", 1920],
    ],
  );
});

test("generated preview cache coalesces requests, evicts by byte budget and recovers from failures", async () => {
  const read = previewCache(4);
  let count = 0;
  const load = async () => new Uint8Array([++count, 1]);
  await Promise.all([read("a", load), read("a", load)]);
  await read("b", load);
  await read("a", load);
  await read("c", load);
  assert.equal(count, 3);
  assert.equal((await read("b", load))?.[0], 4);
  await assert.rejects(
    read("error", async () => {
      throw Error("offline");
    }),
  );
  assert.equal((await read("error", load))?.[0], 5);
});
