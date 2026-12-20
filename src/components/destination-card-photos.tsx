"use client";
import { useState, type KeyboardEvent, type MouseEvent } from "react";
import { ContentImage } from "./ui/content-image";

/** Native swipe scrolling, with only the current and neighboring photos loaded. */
export function DestinationCardPhotos({
  images,
  title,
  eager,
}: {
  images: string[];
  title: string;
  eager: boolean;
}) {
  const [active, setActive] = useState(0);
  const [exploring, setExploring] = useState(false);
  return (
    <div className="destination-card-photos">
      <div
        className="destination-card-photos__track"
        role={images.length > 1 ? "group" : undefined}
        aria-label={images.length > 1 ? title + " photos" : undefined}
        tabIndex={images.length > 1 ? 0 : undefined}
        onPointerDown={() => setExploring(true)}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") setExploring(true);
        }}
        onFocus={() => setExploring(true)}
        onKeyDown={(event) => {
          if (
            images.length < 2 ||
            !["ArrowLeft", "ArrowRight"].includes(event.key)
          )
            return;
          event.preventDefault();
          const track = event.currentTarget;
          track.scrollBy({
            left: track.clientWidth * (event.key === "ArrowLeft" ? -1 : 1),
            behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
              ? "instant"
              : "smooth",
          });
        }}
        onScroll={(event) => {
          const track = event.currentTarget;
          const page = Math.min(
            images.length - 1,
            Math.max(
              0,
              Math.round(track.scrollLeft / Math.max(track.clientWidth, 1)),
            ),
          );
          if (page !== active) setActive(page);
        }}
      >
        {images.map((src, index) => (
          <div
            className="destination-card-photos__frame"
            key={`${src}:${index}`}
          >
            {(index === active ||
              ((exploring || active > 0) &&
                Math.abs(index - active) === 1)) && (
              <ContentImage
                src={src}
                alt={`${title}, photo ${index + 1}`}
                loading={eager && index === 0 ? "eager" : "lazy"}
                fetchPriority={index === 0 ? (eager ? "high" : "auto") : "low"}
                sizes="(max-width: 600px) 92vw, (max-width: 900px) 46vw, 400px"
              />
            )}
          </div>
        ))}
      </div>
      {images.length > 1 && (
        <span className="destination-card-photos__count" aria-live="polite">
          {active + 1} / {images.length}
        </span>
      )}
    </div>
  );
}
export function scrollDestinationPhoto(
  event: MouseEvent<HTMLButtonElement> | KeyboardEvent<HTMLAnchorElement>,
  direction: number,
) {
  const track = event.currentTarget
    .closest(".planner-destination-card")
    ?.querySelector<HTMLElement>(".destination-card-photos__track");
  if (!track) return;
  event.preventDefault();
  track.scrollBy({
    left: direction * track.clientWidth,
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
}
