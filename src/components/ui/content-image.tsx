"use client";
import {
  memo,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
  type ComponentProps,
} from "react";
import { responsiveImage } from "@/lib/image-delivery";
import {
  sourceFocalPoint,
  focalPosition,
  stripFocalPoint,
} from "@/lib/focal-point";

export const ContentImage = memo(function ContentImage({
  alt = "",
  src,
  className,
  sizes = "(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 33vw",
  fetchPriority,
  loading = fetchPriority === "high" ? "eager" : "lazy",
  style,
  onUnavailable,
  ...props
}: ComponentProps<"img"> & { onUnavailable?: () => void }) {
  const source = typeof src === "string" ? src : "";
  const [failure, setFailure] = useState<{ source: string; attempt: number }>();
  const attempt = failure?.source === source ? failure.attempt : 0;
  const standard = useMemo(() => responsiveImage(source), [source]);
  const original = useMemo(() => stripFocalPoint(source), [source]);
  const focal = useMemo(() => sourceFocalPoint(source), [source]);
  const delivery = attempt === 3 ? { src: original } : standard;
  const recover = useCallback(() => {
    // Give a transient failure one retry at the correct display size before
    // attempting the larger source. Leave the card mounted while offline.
    const next =
      attempt === 0 ? 1 : attempt === 2 && original !== standard.src ? 3 : 4;
    setFailure({ source, attempt: next });
  }, [attempt, source, standard.src, original]);
  const checkHydratedImage = useCallback(
    (node: HTMLImageElement | null) => {
      if (node?.complete && node.naturalWidth === 0) recover();
    },
    [recover],
  );
  useEffect(() => {
    if (attempt !== 1 && attempt !== 4) return;
    const resume = () => setFailure({ source, attempt: attempt === 1 ? 2 : 0 });
    const timer =
      attempt === 1
        ? window.setTimeout(() => {
            if (navigator.onLine) resume();
          }, 450)
        : undefined;
    window.addEventListener("online", resume);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", resume);
    };
  }, [attempt, source]);
  const reportFailure = useEffectEvent(() => onUnavailable?.());
  useEffect(() => {
    if (attempt === 4) reportFailure();
  }, [attempt]);
  return attempt === 4 ? (
    <span
      className={`${className || ""} p2-photo-fallback`}
      role={alt ? "img" : undefined}
      aria-label={alt ? `${alt} — photo unavailable` : undefined}
      aria-hidden={!alt || undefined}
    >
      Photo unavailable
    </span>
  ) : (
    <img
      {...props}
      key={source + (attempt === 1 ? 0 : attempt)}
      ref={attempt === 1 ? undefined : checkHydratedImage}
      {...delivery}
      sizes={
        loading === "lazy" && sizes && !sizes.startsWith("auto")
          ? "auto, " + sizes
          : sizes
      }
      loading={loading}
      fetchPriority={fetchPriority}
      alt={alt}
      className={className}
      decoding="async"
      style={{
        ...(focal
          ? { objectPosition: focalPosition(focal), objectFit: "cover" }
          : {}),
        ...style,
      }}
      onError={attempt === 1 ? undefined : recover}
    />
  );
});
