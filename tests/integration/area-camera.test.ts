import test from "node:test";
import assert from "node:assert/strict";
import catalog from "../../src/data/map.json";
import { areaOverview } from "../../src/lib/area-camera";

const r = Math.PI / 180;
const y = (lat: number) => -Math.asinh(Math.tan(lat * r)) / (2 * Math.PI);

function project(
  width: number,
  height: number,
  compact = false,
  areas = catalog.areas,
) {
  const { center, bearing, zoom, maxBounds } = areaOverview(
    { clientWidth: width, clientHeight: height },
    areas,
    compact,
  );
  const world = 512 * 2 ** zoom;
  const [sw, ne] = maxBounds;
  // Mapbox otherwise silently zooms in to keep the full view in maxBounds.
  assert.ok(((ne[0] - sw[0]) / 360) * world >= width);
  assert.ok((y(sw[1]) - y(ne[1])) * world >= height);
  const c = Math.cos(bearing * r);
  const s = Math.sin(bearing * r);
  return Object.fromEntries(
    areas.map(({ coords: [lng, lat], slug }) => {
      const dx = ((lng - center[0]) * world) / 360;
      const dy = (y(lat) - y(center[1])) * world;
      return [
        slug,
        [
          Math.round(width / 2 + dx * c + dy * s),
          Math.round(height / 2 + dy * c - dx * s),
        ],
      ];
    }),
  );
}

test("wide and compact area maps keep all seven pins clear of the edges", () => {
  for (const [width, height] of [
    [1917, 812],
    [3440, 940],
    [1366, 657],
    [844, 350],
    [360, 580],
  ]) {
    const points = project(width, height, width === 360);
    assert.equal(Object.keys(points).length, 7);
    for (const [x, y] of Object.values(points)) {
      assert.ok(x >= 40 && x <= width - 40);
      assert.ok(y >= 40 && y <= height - 40);
    }
  }
});

test("phone composition matches the native Mercator camera at 390 by 760", () => {
  assert.deepEqual(project(390, 760), {
    busuanga: [282, 126],
    coron: [316, 133],
    "el-nido": [257, 247],
    "ppc-north": [231, 384],
    "puerto-princesa": [210, 410],
    "ppc-south": [208, 448],
    balabac: [85, 674],
  });
  const moved = catalog.areas.map((a) =>
    a.slug === "busuanga" ? { ...a, coords: [120.9, 13.2] } : a,
  );
  assert.ok(project(320, 510, false, moved).busuanga[1] >= 96);
});
