"use client";
import { ContentImage } from "@/components/ui/content-image";
import {
  categoriesForArea,
  type CategoryDisplayByArea,
} from "@/lib/category-display";

/* eslint-disable @next/next/no-location-assign-relative-destination -- The source archive enhancement owns document-level filter/history state; preserve its full-page navigation contract. */

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { Map as MapboxMap, LngLat, LngLatBounds } from "mapbox-gl";
import staticMapData from "@/data/map.json";
import { PlanningMap, type PlanningMapProps } from "./planning-map";
import { labelMapControls } from "@/lib/map-accessibility";
import { MapFeedback } from "./map-feedback";
import { useSearchParams } from "next/navigation";

export interface MapConfiguration {
  areas: {
    name: string;
    slug: string;
    coords: number[];
    desc: string;
    zoom?: number;
  }[];
  categories: {
    displayOrder?: number;
    name: string;
    slug: string;
    image: string;
    imageAspectRatio?: number;
  }[];
  availability: Record<string, Record<string, number>>;
  categoryCounts?: Record<string, number>;
  areaCategoryDisplay?: CategoryDisplayByArea;
}
export type MapTaxonomy = Pick<
  MapConfiguration,
  "areas" | "categories" | "areaCategoryDisplay"
>;
type Area = MapConfiguration["areas"][number];
type SavedView = {
  center: LngLat;
  zoom: number;
  bearing: number;
  pitch: number;
  bounds: LngLatBounds | null;
};
const configuredMapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
export const MAPBOX_TOKEN = configuredMapboxToken?.startsWith("pk.")
  ? configuredMapboxToken
  : "";

export function PalawanMap({
  data,
  planning,
}: {
  data?: MapConfiguration;
  planning?: PlanningMapProps;
}) {
  const [catalog, setCatalog] = useState(data);
  useEffect(() => {
    if (!data || planning) return;
    let request: AbortController | undefined;
    const refresh = async () => {
      if (document.hidden || !navigator.onLine || request) return;
      const controller = new AbortController();
      request = controller;
      try {
        const response = await fetch("/api/v1/maps/", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const next = (await response.json()) as MapConfiguration;
        if (
          !controller.signal.aborted &&
          Array.isArray(next.areas) &&
          Array.isArray(next.categories) &&
          next.availability
        )
          setCatalog((previous) =>
            JSON.stringify(previous) === JSON.stringify(next) ? previous : next,
          );
      } catch {
        /* Retain the last loaded map when the connection drops. */
      } finally {
        request = undefined;
      }
    };
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      request?.abort();
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [data, planning]);
  return planning ? (
    <PlanningMap {...planning} />
  ) : (
    <AreaMap key={JSON.stringify(catalog)} data={catalog} />
  );
}
export function AreaMap({
  data: mapData = staticMapData,
  compact = false,
  initialArea,
  onChooseCategory,
}: {
  data?: MapConfiguration;
  compact?: boolean;
  initialArea?: Area;
  onChooseCategory?: (
    area: Area,
    category: MapConfiguration["categories"][number],
  ) => void;
}) {
  const uniqueId = useId();
  const titleId = compact ? `${uniqueId}-area-name` : "overlay-area-name";
  const AreaHeading = compact ? "h3" : "h2";
  const selectAreaRef = useRef<((area: Area) => void) | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapboxMap | null>(null);
  const savedView = useRef<SavedView | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const escapeLink = useRef<HTMLAnchorElement>(null);
  const query = useSearchParams();
  const returnArea = query.get("map_area");
  const returnPage = query.get("map_page");
  const [selected, setSelected] = useState<Area | null>(
    () =>
      initialArea ||
      (!compact && returnArea
        ? mapData.areas.find((area) => area.slug === returnArea)
        : null) ||
      null,
  );
  const savedPage =
    !compact && /^\d{1,3}$/.test(returnPage ?? "") ? Number(returnPage) : 0;
  const [page, setPage] = useState(savedPage);
  const [unavailable, setUnavailable] = useState(false);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (compact || !returnArea) return;
    const area = mapData.areas.find((item) => item.slug === returnArea);
    if (!area) return;
    void Promise.resolve().then(() => {
      setSelected(area);
      setPage(savedPage);
    });
  }, [compact, returnArea, savedPage, mapData]);
  const drag = useRef({ x: 0, y: 0, dy: 0, axis: "", active: false });

  useEffect(() => {
    let disposed = false;
    const timeout = setTimeout(() => {
      if (!disposed) setUnavailable(true);
    }, 20000);
    let map: MapboxMap | undefined;
    let glowFrame = 0;
    let overlayTimer: ReturnType<typeof setTimeout>;
    let resizeTimer: ReturnType<typeof setTimeout>;
    let observer: IntersectionObserver | undefined;
    let sizeObserver: ResizeObserver | undefined;
    let resize: (() => void) | undefined;
    const targets: HTMLButtonElement[] = [];
    const points = mapData.areas.filter((area) => area.coords.length === 2);
    const bounds: [[number, number], [number, number]] = [
      [
        Math.min(117.75, ...points.map((a) => a.coords[0])),
        Math.min(8.35, ...points.map((a) => a.coords[1])),
      ],
      [
        Math.max(119.55, ...points.map((a) => a.coords[0])),
        Math.max(11.3, ...points.map((a) => a.coords[1])),
      ],
    ];
    const overviewPadding = compact ? 32 : 45;
    function nearest(ids: number[], x: number, y: number) {
      let distance = Infinity;
      let closest: Area | undefined;
      for (const id of ids) {
        const area = mapData.areas[id];
        if (!map || !area || area.coords.length !== 2) continue;
        const point = map.project(area.coords as [number, number]);
        const d = Math.hypot(point.x - x, point.y - y);
        if (d < distance) {
          distance = d;
          closest = area;
        }
      }
      return closest;
    }
    async function initialize() {
      const mapbox = (await import("mapbox-gl")).default;
      if (disposed || !container.current) return;
      if (!mapbox.supported()) {
        setUnavailable(true);
        return;
      }
      mapbox.accessToken = MAPBOX_TOKEN;
      try {
        map = new mapbox.Map({
          container: container.current,
          style: "mapbox://styles/mapbox/satellite-v9",
          bounds,
          fitBoundsOptions: { padding: overviewPadding, animate: false },
          pitch: 0,
          bearing: 0,
          maxBounds: [
            [114.3, 4.8],
            [122.7, 14.7],
          ],
          minZoom: 2,
          maxZoom: 17,
          dragPan: true,
          scrollZoom: true,
          boxZoom: true,
          doubleClickZoom: true,
          touchZoomRotate: true,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          keyboard: true,
          cooperativeGestures: compact,
        });
      } catch {
        setUnavailable(true);
        return;
      }
      mapRef.current = map;
      if (compact) {
        sizeObserver = new ResizeObserver(() => map?.resize());
        sizeObserver.observe(container.current);
      }
      map
        .getCanvas()
        .setAttribute(
          "aria-label",
          compact ? "Planner area map" : "Palawan area map",
        );
      map.addControl(
        new mapbox.NavigationControl({ showCompass: false }),
        "top-right",
      );
      labelMapControls(container.current);
      let touched = false,
        lastHeight = container.current.clientHeight;
      ["mousedown", "touchstart", "wheel", "keydown"].forEach((event) =>
        map!.getContainer().addEventListener(
          event,
          () => {
            touched = true;
          },
          { passive: true },
        ),
      );
      resize = () => {
        if (
          !map ||
          touched ||
          Math.abs(map.getContainer().clientHeight - lastHeight) < 40
        )
          return;
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          if (!map || touched) return;
          lastHeight = map.getContainer().clientHeight;
          map.fitBounds(bounds, { padding: overviewPadding, animate: false });
        }, 200);
      };
      window.addEventListener("resize", resize, { passive: true });
      map.on("error", (event) => {
        if (/401|403|token|WebGL/i.test(event.error.message))
          setUnavailable(true);
      });
      map.on("load", () => {
        if (!map || disposed) return;
        clearTimeout(timeout);
        setReady(true);
        setUnavailable(false);
        container.current?.setAttribute("data-map-ready", "true");
        map.addSource("areas", {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: mapData.areas.flatMap((area, id) =>
              area.coords.length !== 2
                ? []
                : [
                    {
                      type: "Feature",
                      id,
                      geometry: { type: "Point", coordinates: area.coords },
                      properties: {
                        name: area.name,
                        slug: area.slug,
                        desc: area.desc,
                      },
                    },
                  ],
            ),
          },
        });
        map.addLayer({
          id: "areas-hit",
          type: "circle",
          source: "areas",
          paint: {
            "circle-radius": [
              "interpolate",
              ["linear"],
              ["zoom"],
              7,
              30,
              11,
              40,
            ],
            "circle-color": "#000",
            "circle-opacity": 0,
          },
        });
        map.addLayer({
          id: "areas-glow",
          type: "circle",
          source: "areas",
          paint: {
            "circle-radius": 12,
            "circle-color": "rgba(7,157,155,0.15)",
            "circle-blur": 0.8,
          },
        });
        map.addLayer({
          id: "areas-dot",
          type: "circle",
          source: "areas",
          paint: {
            "circle-radius": 6,
            "circle-color": "#079d9b",
            "circle-stroke-width": 2,
            "circle-stroke-color": "#fff",
          },
        });

        map.addLayer({
          id: "areas-center",
          type: "circle",
          source: "areas",
          paint: { "circle-radius": 2, "circle-color": "#fff" },
        });

        function selectArea(area: Area) {
          if (!map) return;
          touched = true;
          savedView.current ??= {
            center: map.getCenter(),
            pitch: map.getPitch(),
            bearing: map.getBearing(),
            zoom: map.getZoom(),
            bounds: map.getMaxBounds(),
          };
          map.setMaxZoom(17);
          map.setMaxBounds(undefined);
          map.flyTo({
            center: area.coords as [number, number],
            zoom: area.zoom ?? 13,
            bearing: matchMedia("(prefers-reduced-motion: reduce)").matches
              ? 0
              : 24,
            pitch: matchMedia("(prefers-reduced-motion: reduce)").matches
              ? 0
              : 24,
            duration: matchMedia("(prefers-reduced-motion: reduce)").matches
              ? 0
              : 1500,
            essential: false,
          });
          clearTimeout(overlayTimer);
          overlayTimer = setTimeout(
            () => {
              if (!disposed) {
                setSelected(area);
                setPage(0);
              }
            },
            compact || matchMedia("(prefers-reduced-motion: reduce)").matches
              ? 0
              : 800,
          );
        }
        selectAreaRef.current = selectArea;
        mapData.areas.forEach((area, id) => {
          if (area.coords.length !== 2) return;
          const button = document.createElement("button");
          button.type = "button";
          button.className = "map-area-target";
          button.dataset.area = area.slug;
          button.setAttribute("role", "button");
          button.setAttribute("aria-label", `Explore ${area.name}`);
          const label = document.createElement("span");
          label.textContent = area.name;
          button.appendChild(label);
          button.addEventListener("click", (event) => {
            event.stopPropagation();
            const rect = map!.getContainer().getBoundingClientRect();
            const tapped =
              event.detail && event.target === button
                ? nearest(
                    mapData.areas.map((_, i) => i),
                    event.clientX - rect.left,
                    event.clientY - rect.top,
                  )
                : undefined;
            selectArea(tapped ?? area);
          });
          button.addEventListener("mouseenter", () => {
            hovered = id;
            lastHovered = id;
            targetRadius = 24;
            targetOpacity = 0.4;
            targetDot = 9;
            label.style.textShadow = "0 0 8px rgba(7,157,155,.8)";
            if (!glowFrame) glowFrame = requestAnimationFrame(animateGlow);
          });
          button.addEventListener("mouseleave", () => {
            hovered = null;
            targetRadius = 12;
            targetOpacity = 0.15;
            targetDot = 6;
            label.style.textShadow = "";
            if (!glowFrame) glowFrame = requestAnimationFrame(animateGlow);
          });
          new mapbox.Marker({ element: button, anchor: "center" })
            .setLngLat(area.coords as [number, number])
            .addTo(map!);
          targets.push(button);
        });
        let hovered: number | null = null,
          lastHovered: number | null = null;
        let radius = 12,
          opacity = 0.15,
          dot = 6;
        let targetRadius = 12,
          targetOpacity = 0.15,
          targetDot = 6;
        function animateGlow() {
          if (!map || disposed) return;
          radius += (targetRadius - radius) * 0.08;
          opacity += (targetOpacity - opacity) * 0.08;
          dot += (targetDot - dot) * 0.08;
          const id = hovered ?? lastHovered;
          if (id !== null) {
            map.setPaintProperty("areas-glow", "circle-radius", [
              "case",
              ["==", ["id"], id],
              radius,
              12,
            ]);
            map.setPaintProperty("areas-glow", "circle-color", [
              "case",
              ["==", ["id"], id],
              `rgba(7,157,155,${opacity.toFixed(3)})`,
              "rgba(7,157,155,0.15)",
            ]);
            map.setPaintProperty("areas-dot", "circle-radius", [
              "case",
              ["==", ["id"], id],
              dot,
              6,
            ]);
          }
          if (
            Math.abs(radius - targetRadius) > 0.1 ||
            Math.abs(dot - targetDot) > 0.1
          )
            glowFrame = requestAnimationFrame(animateGlow);
          else {
            glowFrame = 0;
            if (hovered === null) {
              map.setPaintProperty("areas-glow", "circle-radius", 12);
              map.setPaintProperty("areas-dot", "circle-radius", 6);
              lastHovered = null;
            }
          }
        }
        map.on("mousemove", "areas-hit", (event) => {
          if (!map) return;
          map.getCanvas().style.cursor = "pointer";
          const id = Number(event.features?.[0]?.id);
          if (!Number.isFinite(id) || id === hovered) return;
          hovered = id;
          lastHovered = id;
          targetRadius = 24;
          targetOpacity = 0.4;
          targetDot = 9;
          if (!glowFrame) glowFrame = requestAnimationFrame(animateGlow);
        });
        map.on("mouseleave", "areas-hit", () => {
          if (!map) return;
          map.getCanvas().style.cursor = "";
          hovered = null;
          targetRadius = 12;
          targetOpacity = 0.15;
          targetDot = 6;
          if (!glowFrame) glowFrame = requestAnimationFrame(animateGlow);
        });
        map.on("click", "areas-hit", (event) => {
          const tapped = nearest(
            (event.features ?? []).map((feature) => Number(feature.id)),
            event.point.x,
            event.point.y,
          );
          if (tapped) selectArea(tapped);
        });
        observer = new IntersectionObserver(
          (entries) =>
            entries.forEach((entry) =>
              escapeLink.current?.classList.toggle(
                "is-hidden",
                entry.intersectionRatio < 0.5,
              ),
            ),
          { threshold: [0, 0.25, 0.5, 0.75, 1] },
        );
        observer.observe(container.current!);
      });
    }
    const start = () =>
      void initialize().catch(() => {
        if (!disposed) setUnavailable(true);
      });
    const activation =
      !compact && "IntersectionObserver" in window
        ? new IntersectionObserver(
            (entries) => {
              if (entries.some((entry) => entry.isIntersecting)) {
                activation?.disconnect();
                start();
              }
            },
            { rootMargin: "400px" },
          )
        : null;
    if (activation && container.current) activation.observe(container.current);
    else start();
    return () => {
      disposed = true;
      activation?.disconnect();
      clearTimeout(timeout);
      clearTimeout(overlayTimer);
      clearTimeout(resizeTimer);
      cancelAnimationFrame(glowFrame);
      observer?.disconnect();
      sizeObserver?.disconnect();
      if (resize) window.removeEventListener("resize", resize);
      map?.remove();
      mapRef.current = null;
      selectAreaRef.current = null;
    };
  }, [mapData, compact, attempt]);

  const close = useCallback(() => {
    setSelected(null);
    if (!compact) {
      const url = new URL(location.href);
      url.searchParams.delete("map_area");
      url.searchParams.delete("map_page");
      history.replaceState(null, "", url);
    }
    const map = mapRef.current;
    const saved = savedView.current;
    savedView.current = null;
    if (!map || !saved) return;
    map.stop();
    map.once("moveend", () => {
      map.setMaxBounds(saved.bounds ?? undefined);
    });
    map.flyTo({
      center: saved.center,
      zoom: saved.zoom,
      bearing: saved.bearing,
      pitch: saved.pitch,
      duration: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : 1200,
      essential: false,
    });
  }, [compact, setSelected]);
  useEffect(() => {
    if (!selected) return;
    const previous = document.activeElement as HTMLElement | null;
    if (!compact && returnArea)
      container.current?.scrollIntoView({ block: "start" });
    if (!compact) document.body.style.overflow = "hidden";
    rail.current?.scrollTo({
      left: (rail.current?.clientWidth ?? 0) * savedPage,
      behavior: "instant",
    });
    panel.current?.focus();
    function keys(event: KeyboardEvent) {
      if (event.key === "Escape") {
        close();
        return;
      }
      if (compact || event.key !== "Tab") return;
      const items = Array.from(
        panel.current?.querySelectorAll<HTMLElement>(
          "button:not([disabled])",
        ) || [],
      ).filter((el) => el.offsetParent !== null);
      const first = items[0],
        last = items.at(-1);
      if (
        event.shiftKey &&
        (document.activeElement === first ||
          document.activeElement === panel.current)
      ) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener("keydown", keys);
    return () => {
      if (!compact) document.body.style.overflow = "";
      document.removeEventListener("keydown", keys);
      previous?.focus({ preventScroll: true });
    };
  }, [selected, compact, savedPage, returnArea, close]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map?.getLayer("areas-dot")) return;
    map.setPaintProperty("areas-dot", "circle-color", [
      "case",
      ["==", ["get", "slug"], selected?.slug ?? ""],
      "#d4a344",
      "#079d9b",
    ]);
  }, [ready, selected?.slug]);

  const available = selected
    ? (mapData.availability as Record<string, Record<string, number>>)[
        selected.slug
      ]
    : null;
  const categories = categoriesForArea(
    mapData.categories,
    selected?.slug,
    mapData.areaCategoryDisplay,
  ).filter((cat) => !selected || (available?.[cat.slug] ?? 0) > 0);
  const pages = Array.from(
    { length: Math.ceil(categories.length / 6) },
    (_, i) => categories.slice(i * 6, i * 6 + 6),
  );
  const tile = (cat: (typeof categories)[number]) => (
    <button
      className="category-btn"
      type="button"
      key={cat.slug}
      data-cat={cat.slug}
      onClick={() => {
        if (selected) {
          if (onChooseCategory) onChooseCategory(selected, cat);
          else {
            const url = new URL(location.href);
            url.searchParams.set("map_area", selected.slug);
            if (page) url.searchParams.set("map_page", String(page));
            else url.searchParams.delete("map_page");
            history.replaceState(null, "", url);
            window.location.assign(`/area/${selected.slug}/${cat.slug}/`);
          }
        }
      }}
    >
      {cat.image && (
        <ContentImage
          sizes={
            compact
              ? "(max-width: 767px) 40vw, 220px"
              : "(max-width: 600px) 48vw, (max-width: 1199px) 16vw, 180px"
          }
          className="category-thumb"
          src={cat.image}
          alt=""
          loading="eager"
          fetchPriority="low"
        />
      )}
      <span className="category-label">{cat.name}</span>
    </button>
  );
  return (
    <div
      className={compact ? "p2-area-map-compact" : "p2-main-area-map"}
      data-map-attempt={attempt}
    >
      <div className="palawan-map-wrap" style={{ position: "relative" }}>
        <div
          id={compact ? undefined : "palawan-map"}
          className={compact ? "p2-area-map-canvas" : undefined}
          role="region"
          ref={container}
          aria-label="Interactive Palawan destination map"
        />
        <MapFeedback
          loading={!ready && !unavailable}
          error={unavailable}
          className="map-unavailable"
          retry={() => {
            setReady(false);
            setUnavailable(false);
            setAttempt((n) => n + 1);
          }}
        >
          {compact ? (
            "Choose an area below to keep exploring."
          ) : (
            <>
              Browse an area:{" "}
              {mapData.areas.map((area) => (
                <button
                  type="button"
                  className="map-fallback-area"
                  key={area.slug}
                  aria-label={`Explore ${area.name}`}
                  onClick={() =>
                    selectAreaRef.current
                      ? selectAreaRef.current(area)
                      : setSelected(area)
                  }
                >
                  {area.name}
                </button>
              ))}
            </>
          )}
        </MapFeedback>
        {!compact && (
          <div className="upd-map-escape-dock">
            <a
              ref={escapeLink}
              className={`upd-map-escape is-hidden${selected ? " is-suppressed" : ""}`}
              href="#featured"
            >
              ↓ Featured destinations
            </a>
          </div>
        )}
      </div>
      {compact && (
        <div className="p2-map-areas" role="group" aria-label="Choose an area">
          {mapData.areas.map((area) => (
            <button
              type="button"
              key={area.slug}
              className="p2-button p2-button--quiet"
              aria-pressed={selected?.slug === area.slug}
              onClick={() =>
                selectAreaRef.current
                  ? selectAreaRef.current(area)
                  : setSelected(area)
              }
            >
              {area.name}
            </button>
          ))}
        </div>
      )}
      <div
        className={`map-overlay${selected ? " active" : ""}`}
        id={compact ? undefined : "map-overlay"}
        aria-hidden={!selected}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        inert={!selected}
      >
        <div
          className={`category-panel${selected && !categories.length ? " area-empty" : ""}`}
          ref={panel}
          role={compact ? "region" : "dialog"}
          aria-modal={compact ? undefined : true}
          aria-labelledby={titleId}
          tabIndex={-1}
          onTouchStart={(event) => {
            if (compact) return;
            drag.current = {
              x: event.touches[0].clientX,
              y: event.touches[0].clientY,
              dy: 0,
              axis: "",
              active: true,
            };
          }}
          onTouchMove={(event) => {
            if (compact) return;
            const d = drag.current;
            const dx = event.touches[0].clientX - d.x,
              dy = event.touches[0].clientY - d.y;
            if (!d.axis && (Math.abs(dx) > 8 || Math.abs(dy) > 8))
              d.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
            if (d.axis === "y" && dy > 0) {
              d.dy = dy;
              event.currentTarget.style.transform = `translateY(${dy}px)`;
            }
          }}
          onTouchEnd={(event) => {
            if (compact) return;
            event.currentTarget.style.transform = "";
            if (drag.current.dy > 90) close();
            drag.current.active = false;
          }}
        >
          <span className="sheet-handle" />
          <AreaHeading id={titleId}>{selected?.name}</AreaHeading>
          <div
            className="area-subtitle"
            id={compact ? undefined : "overlay-area-desc"}
          >
            {selected?.desc}
          </div>
          {selected && categories.length === 0 && (
            <p role="status">
              We’re still exploring this area. New destinations will be added
              soon.
            </p>
          )}
          <div
            className="category-buttons"
            ref={rail}
            style={
              {
                "--cat-rows": Math.max(
                  1,
                  Math.ceil(Math.min(categories.length, 6) / 2),
                ),
              } as React.CSSProperties
            }
            onScroll={(event) =>
              setPage(
                Math.round(
                  event.currentTarget.scrollLeft /
                    event.currentTarget.clientWidth,
                ),
              )
            }
          >
            {selected
              ? pages.map((cats, i) => (
                  <div className="category-page" key={i}>
                    {cats.map(tile)}
                  </div>
                ))
              : categories.map(tile)}
          </div>
          <div
            className="category-dots"
            id={compact ? undefined : "category-dots"}
            hidden={!selected || pages.length <= 1}
          >
            {selected &&
              pages.map((_, i) => (
                <button
                  type="button"
                  key={i}
                  className={`category-dot${page === i ? " is-active" : ""}`}
                  aria-label={`Page ${i + 1} of ${pages.length}`}
                  onClick={() =>
                    rail.current?.scrollTo({
                      left: rail.current.clientWidth * i,
                      behavior: matchMedia("(prefers-reduced-motion: reduce)")
                        .matches
                        ? "instant"
                        : "smooth",
                    })
                  }
                />
              ))}
          </div>
          <button
            type="button"
            className="back-btn"
            id={compact ? undefined : "overlay-back"}
            onClick={close}
          >
            {categories.length ? "Back to Map" : "Explore other areas"}
          </button>
        </div>
      </div>
    </div>
  );
}
