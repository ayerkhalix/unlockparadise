import assert from "node:assert/strict";
import test from "node:test";
import {
  destinationSocialMetadata,
  socialCover,
  socialImageVersion,
} from "../../src/lib/social-preview";

const id = "299aa6ce-6db7-473d-8742-0c672f37d353";
const place = {
  id,
  slug: "sample-private-cove",
  title: "Sample Private Cove",
  vip_content: false,
  place_details: {
    excerpt: "A quiet cove &amp; beach.",
    description: "<p>Destination guide.</p>",
    seo: {
      description: "<script>ignored</script><p>A quiet cove &amp; beach.</p>",
    },
  },
  place_media: [
    {
      media_id: "69a64910-150b-41ae-8d02-0ddce03c0522",
      media: {
        bucket: "destination-private",
        object_path: "sample-private-cove.jpg",
        status: "ready",
        checksum: "fixture-checksum",
        mime_type: "image/jpeg",
      },
    },
  ],
};

test("free destination shares use the destination name, brand tagline and versioned cover", () => {
  const metadata = destinationSocialMetadata(place);
  assert.equal(metadata.title, place.title);
  assert.equal(metadata.description, "A quiet cove & beach.");
  assert.equal(metadata.openGraph?.title, place.title);
  assert.equal(metadata.openGraph?.description, "The side of Palawan they didn’t tell you.");
  assert.equal(metadata.twitter?.title, place.title);
  assert.equal(metadata.twitter?.description, metadata.openGraph?.description);
  const social = JSON.stringify(metadata);
  assert.match(
    social,
    new RegExp(`/api/social-preview/${id}/\\?v=[a-f0-9]{64}`),
  );
  assert.match(social, /"width":1200,"height":630/);
  assert.match(social, /"card":"summary_large_image"/);
  assert.doesNotMatch(social, /ignored|sample-private-cove\.jpg/);
});

test("exclusive metadata never serializes identifying fields, and reclassification changes its image URL", () => {
  const exclusive = { ...place, vip_content: true };
  const metadata = destinationSocialMetadata(exclusive);
  assert.equal(metadata.openGraph?.title, "Unlock Paradise");
  assert.equal(metadata.openGraph?.description, "Discover the side of Palawan they didn’t tell you.");
  assert.equal(metadata.twitter?.title, "Unlock Paradise");
  assert.equal(metadata.twitter?.description, metadata.openGraph?.description);
  const social = JSON.stringify(metadata);
  assert.match(social, new RegExp(`/place/${id}/`));
  assert.match(social, /api\/social-preview/);
  assert.doesNotMatch(
    social,
    /Sample Private Cove|sample-private-cove|quiet cove|Destination guide/,
  );
  assert.notEqual(
    socialImageVersion(exclusive, socialCover(exclusive)!),
    socialImageVersion(place, socialCover(place)!),
  );
});

test("cover changes version the preview, while missing images fall back to the brand", () => {
  const version = socialImageVersion(place, socialCover(place)!);
  const updated = {
    ...place,
    place_media: [
      {
        ...place.place_media[0],
        media: { ...place.place_media[0].media, checksum: "changed" },
      },
    ],
  };
  assert.notEqual(version, socialImageVersion(updated, socialCover(updated)!));
  const missing = destinationSocialMetadata({ ...place, place_media: [] });
  assert.match(
    JSON.stringify(missing.openGraph),
    /social-preview-fallback\.jpg/,
  );
});

test("changing the saved focal point refreshes the social image", () => {
  const focused = {
    ...place,
    place_media: [{ ...place.place_media[0], focal_x: 25, focal_y: 75 }],
  };
  const cover = socialCover(focused)!;
  assert.deepEqual(cover.focus, { x: 25, y: 75 });
  assert.notEqual(
    socialImageVersion(focused, cover),
    socialImageVersion(place, socialCover(place)!),
  );
});
