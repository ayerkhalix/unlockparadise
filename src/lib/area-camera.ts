type Point = [number, number];
type Viewport = { clientWidth: number; clientHeight: number };

const radians = Math.PI / 180;
const mercatorY = (lat: number) =>
  0.5 - Math.asinh(Math.tan(lat * radians)) / (2 * Math.PI);
const latitude = (y: number) =>
  Math.atan(Math.sinh((0.5 - y) * 2 * Math.PI)) / radians;

// Match the app's map-camera.ts on phones. Mapbox uses a 512 px Mercator world
// at zoom zero. Measure the rotated pin offsets before fitting the outer islands.
function phoneCamera(points: number[][], w: number, h: number) {
  const scale = Math.min(1, w / 440, h / 832.134);
  const islands =
    !points.length ||
    points.some(([x, y]) => x < 117.75 || x > 119.65 || y < 8.35 || y > 11.5);
  const center: Point = islands ? [118.64, 10.21] : [118.6541, 10.1451];
  const bearing = islands ? 14.5 : 9.36;
  const v = bearing * radians;
  let world = 512 * 2 ** (islands ? 6.52 : 6.7241) * scale;
  if (islands) {
    for (const [lng, lat] of points) {
      const dx = (lng - center[0]) / 360;
      const dy = mercatorY(lat) - mercatorY(center[1]);
      const x = dx * Math.cos(v) + dy * Math.sin(v);
      const y = dy * Math.cos(v) - dx * Math.sin(v);
      const topOrBottom =
        y < 0 ? Math.min(126, h * 0.19) : Math.min(59, h * 0.1);
      if (x)
        world = Math.min(world, (w / 2 - Math.min(40, w * 0.12)) / Math.abs(x));
      if (y) world = Math.min(world, (h / 2 - topOrBottom) / Math.abs(y));
    }
  }
  return { center, bearing, world };
}

function wideCamera(
  points: number[][],
  w: number,
  h: number,
  compact: boolean,
) {
  const longitudes = points.map(([x]) => x);
  const latitudes = points.map(([, y]) => y);
  const west = Math.min(117.75, ...longitudes);
  const east = Math.max(119.55, ...longitudes);
  const north = mercatorY(Math.max(11.3, ...latitudes));
  const south = mercatorY(Math.min(8.35, ...latitudes));
  // Clear the fixed header, map fade, attribution and featured link.
  const top = Math.min(compact ? 44 : 118, h * 0.21);
  const bottom = Math.min(compact ? 48 : 86, h * 0.16);
  const side = Math.min(compact ? 52 : 90, w * 0.18);
  const world = Math.min(
    ((w - 2 * side) * 360) / (east - west),
    (h - top - bottom) / (south - north),
  );
  const center: Point = [
    (west + east) / 2,
    latitude((north + south) / 2 - (top - bottom) / (2 * world)),
  ];
  return { center, bearing: 0, world };
}

export function areaOverview(
  view: Viewport,
  areas: readonly { coords: number[] }[],
  compact = false,
) {
  const w = Math.max(1, view.clientWidth);
  const h = Math.max(1, view.clientHeight);
  const points = areas
    .map((area) => area.coords)
    .filter((p) => p.length === 2 && p.every(Number.isFinite));
  const { center, bearing, world } =
    !compact && w <= 800 && w < h
      ? phoneCamera(points, w, h)
      : wideCamera(points, w, h, compact);

  // A fixed maxBounds imposes a minimum zoom. On wide displays that used
  // to override fitBounds and crop Coron, Busuanga and Balabac.
  const angle = bearing * radians;
  const halfWidth =
    ((w * Math.cos(angle) + h * Math.sin(angle)) * 0.55) / world;
  const halfHeight =
    ((h * Math.cos(angle) + w * Math.sin(angle)) * 0.55) / world;
  const cy = mercatorY(center[1]);
  const maxBounds: [Point, Point] = [
    [
      Math.max(-180, Math.min(114.3, center[0] - halfWidth * 360)),
      Math.min(4.8, latitude(cy + halfHeight)),
    ],
    [
      Math.min(180, Math.max(122.7, center[0] + halfWidth * 360)),
      Math.max(14.7, latitude(cy - halfHeight)),
    ],
  ];
  return { center, bearing, zoom: Math.log2(world / 512), pitch: 0, maxBounds };
}
