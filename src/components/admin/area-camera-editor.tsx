"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as MapboxMap, Marker } from "mapbox-gl";
import type { Row } from "./shared";

const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
const overview: [number, number] = [118.64, 10.06];
type Point = [number, number];

export function AreaCameraEditor({
  area,
  onChange,
}: {
  area: Row;
  onChange: () => void;
}) {
  const [lat, setLat] = useState(String(area.latitude ?? ""));
  const [lng, setLng] = useState(String(area.longitude ?? ""));
  const [zoom, setZoom] = useState(String(area.map_zoom ?? 13));
  const [visible, setVisible] = useState(area.visible === true);
  const [unavailable, setUnavailable] = useState(!token?.startsWith("pk."));
  const [ready, setReady] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const view = useRef<MapboxMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const initial = useRef<Point | undefined>(
    area.longitude != null && area.latitude != null
      ? [Number(area.longitude), Number(area.latitude)]
      : undefined,
  );
  const valid =
    !!lat &&
    !!lng &&
    Math.abs(Number(lat)) <= 90 &&
    Math.abs(Number(lng)) <= 180;
  const dirty = useRef(onChange);
  useEffect(() => {
    dirty.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (unavailable) return;
    let stopped = false;
    let observer: ResizeObserver | undefined;
    async function load() {
      const mapbox = (await import("mapbox-gl")).default;
      if (stopped || !container.current) return;
      if (!mapbox.supported()) {
        setUnavailable(true);
        return;
      }
      const map = new mapbox.Map({
        container: container.current,
        accessToken: token,
        style: "mapbox://styles/mapbox/satellite-v9",
        center: initial.current ?? overview,
        zoom: initial.current ? 10 : 5.6,
        maxZoom: 17,
        cooperativeGestures: true,
      });
      view.current = map;
      observer = new ResizeObserver(() => map.resize());
      observer.observe(container.current);
      map.addControl(new mapbox.NavigationControl({ showCompass: false }));
      const pin = new mapbox.Marker({ draggable: true, color: "#079d9b" });
      marker.current = pin;
      function pick(point: { lng: number; lat: number }) {
        const x = ((((point.lng + 180) % 360) + 360) % 360) - 180;
        setLat(point.lat.toFixed(7));
        setLng(x.toFixed(7));
        dirty.current();
      }
      pin.on("dragend", () => pick(pin.getLngLat()));
      map.on("click", (event) => {
        if (!pin.getElement().contains(event.originalEvent.target as Node))
          pick(event.lngLat);
      });
      map.on("error", (event) => {
        if (!stopped && /token|401|403|webgl/i.test(event.error.message))
          setUnavailable(true);
      });
      map.once("load", () => {
        if (!stopped) setReady(true);
      });
    }
    void load().catch(() => {
      if (!stopped) setUnavailable(true);
    });
    return () => {
      stopped = true;
      observer?.disconnect();
      marker.current?.remove();
      view.current?.remove();
      marker.current = null;
      view.current = null;
    };
  }, [unavailable]);

  useEffect(() => {
    const map = view.current;
    const pin = marker.current;
    if (!ready || !map || !pin) return;
    if (!valid) {
      pin.remove();
      return;
    }
    const center: Point = [Number(lng), Number(lat)];
    pin.setLngLat(center);
    if (!pin.getElement().isConnected) pin.addTo(map);
    if (!map.getBounds()?.contains(center)) map.jumpTo({ center });
  }, [lat, lng, ready, valid]);

  function preview() {
    const map = view.current;
    if (!map || !valid) return;
    map.jumpTo({ center: overview, zoom: 5.6, bearing: 0, pitch: 0 });
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    map.flyTo({
      center: [Number(lng), Number(lat)],
      zoom: Number(zoom),
      bearing: reduced ? 0 : 24,
      pitch: reduced ? 0 : 24,
      duration: reduced ? 0 : 1500,
    });
  }
  return (
    <div className="studio-area-camera">
      <h4>Map pin and zoom</h4>
      {unavailable ? (
        <p role="status">
          Map preview unavailable. You can still enter coordinates below.
        </p>
      ) : (
        <>
          <p>Tap the map or drag the pin to choose where travelers zoom in.</p>
          <div
            className="studio-camera-map"
            ref={container}
            aria-label="Area location preview"
          />
        </>
      )}
      <div className="admin-fields">
        <label>
          Latitude
          <input
            name="latitude"
            type="number"
            step="any"
            min="-90"
            max="90"
            required={visible || !!lng}
            value={lat}
            onChange={(e) => setLat(e.target.value)}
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
            required={visible || !!lat}
            value={lng}
            onChange={(e) => setLng(e.target.value)}
          />
        </label>
        <label>
          Zoom level
          <input
            name="map_zoom"
            type="number"
            step="0.01"
            min="7"
            max="17"
            required
            value={zoom}
            onChange={(e) => setZoom(e.target.value)}
          />
        </label>
      </div>
      <div className="admin-actions">
        <button
          type="button"
          disabled={
            !ready ||
            unavailable ||
            !valid ||
            Number(zoom) < 7 ||
            Number(zoom) > 17
          }
          onClick={preview}
        >
          Preview zoom
        </button>
        {area.default_latitude != null && (
          <button
            type="button"
            onClick={() => {
              setLat(String(area.default_latitude));
              setLng(String(area.default_longitude));
              setZoom(String(area.default_zoom ?? 13));
              onChange();
              view.current?.easeTo({
                center: [
                  Number(area.default_longitude),
                  Number(area.default_latitude),
                ],
                zoom: 10,
                bearing: 0,
                pitch: 0,
                duration: 0,
              });
            }}
          >
            Reset to defaults
          </button>
        )}
      </div>
      <label>
        <input
          name="visible"
          type="checkbox"
          checked={visible}
          onChange={(e) => setVisible(e.target.checked)}
        />{" "}
        Show map pin
      </label>
    </div>
  );
}
