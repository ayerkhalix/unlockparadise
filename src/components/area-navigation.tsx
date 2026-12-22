"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import {
  type CSSProperties,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { CategoryReturn } from "./category-return";

type Term = { slug: string; name: string };

function warmPhoto(src?: string) {
  if (
    !src ||
    (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection?.saveData
  )
    return;
  const image = new Image();
  image.fetchPriority = "low";
  image.src = src;
}

function useBannerPhoto(src?: string) {
  const [photo, setPhoto] = useState(src);
  useEffect(() => {
    if (!src || photo === src) return;
    const next = new Image();
    next.onload = () => setPhoto(src);
    next.onerror = () => setPhoto(undefined);
    next.src = src;
    return () => {
      next.onload = next.onerror = null;
    };
  }, [src, photo]);
  return src && photo;
}

function scrollBehavior() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "instant"
    : "smooth";
}

export function AreaNavigation({
  area,
  categories,
}: {
  area: Term & { description?: string | null };
  categories: (Term & { available: boolean; image?: string })[];
}) {
  const selected = useParams<{ category?: string[] }>().category?.[0];
  const current = categories.find((c) => c.slug === selected);
  const photo = useBannerPhoto(current?.image);
  const visible = categories.filter((c) => c.available);
  const page = Math.floor(visible.findIndex((c) => c.slug === selected) / 6);
  const row = useRef<HTMLElement>(null);
  const mounted = useRef(false);
  const [arrows, setArrows] = useState<"none" | "next" | "previous" | "both">(
    "none",
  );

  useEffect(() => {
    const strip = row.current;
    const rail = strip?.parentElement;
    if (!strip || !rail || !matchMedia("(pointer: fine)").matches) return;
    const update = () => {
      const inset = parseFloat(getComputedStyle(strip).paddingLeft);
      // Measure against the full rail so the arrows cannot create their own overflow.
      if (strip.scrollWidth <= rail.clientWidth + 2 * inset + 1)
        setArrows("none");
      else if (strip.scrollLeft <= 1) setArrows("next");
      else if (strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1)
        setArrows("previous");
      else setArrows("both");
    };
    const observer = new ResizeObserver(update);
    observer.observe(strip);
    strip.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      strip.removeEventListener("scroll", update);
    };
  }, [categories]);

  function arrow(direction: "previous" | "next") {
    if (arrows === "none") return null;
    const previous = direction === "previous";
    return (
      <button
        type="button"
        className="area-navigation__arrow"
        aria-label={previous ? "Previous categories" : "Next categories"}
        disabled={arrows !== direction && arrows !== "both"}
        onClick={() => {
          const strip = row.current;
          if (strip)
            strip.scrollBy({
              left: strip.clientWidth * (previous ? -0.75 : 0.75),
              behavior: scrollBehavior(),
            });
        }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d={previous ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    );
  }

  useEffect(() => {
    const strip = row.current;
    if (!strip || strip.scrollWidth <= strip.clientWidth) return;
    // Warm only photos for links the user can see, once per area.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          observer.unobserve(target);
          if (!target.hasAttribute("aria-current"))
            warmPhoto(target.getAttribute("data-photo") || undefined);
        }
      },
      { root: strip },
    );
    strip
      .querySelectorAll("[data-photo]")
      .forEach((link) => observer.observe(link));
    return () => observer.disconnect();
  }, [categories]);

  useLayoutEffect(() => {
    const strip = row.current;
    if (!strip) return;
    const reveal = (animate: boolean) => {
      const active = strip.querySelector('[aria-current="page"]');
      if (!active) return;
      // Move only the strip, and only when the selected link is clipped.
      const bounds = strip.getBoundingClientRect();
      const item = active.getBoundingClientRect();
      const inset = parseFloat(getComputedStyle(strip).paddingLeft);
      const left = item.left - bounds.left - inset;
      const right = item.right - bounds.right + inset;
      const delta = left < -1 ? left : right > 1 ? right : 0;
      if (delta)
        strip.scrollBy({
          left: delta,
          behavior: animate ? scrollBehavior() : "instant",
        });
    };
    reveal(mounted.current);
    mounted.current = true;
    // The initial observer notification must not interrupt an in-flight scroll.
    let width = strip.clientWidth;
    const observer = new ResizeObserver(() => {
      if (width === strip.clientWidth) return;
      width = strip.clientWidth;
      reveal(false);
    });
    observer.observe(strip);
    return () => observer.disconnect();
  }, [selected]);

  return (
    <section className="area-navigation">
      <CategoryReturn
        name={area.name}
        href={`/?map_area=${area.slug}${page > 0 ? `&map_page=${page}` : ""}#palawan-map`}
      />
      <header
        className="upd-feed__header upd-feed__header--hero"
        data-changing-photo={photo !== current?.image || undefined}
        style={
          photo
            ? ({
                "--upd-feed-hero": `url('${photo}')`,
              } as CSSProperties)
            : undefined
        }
      >
        <h1 className="upd-feed__title">
          {current && <span className="upd-feed__title-pre">{area.name}</span>}
          <span className="upd-feed__title-main">
            {current?.name || area.name}
          </span>
        </h1>
        {area.description && (
          <p className="upd-feed__desc">{area.description}</p>
        )}
      </header>
      <div className="area-navigation__rail">
        {arrow("previous")}
        <nav
          className="area-navigation__categories"
          aria-label={`${area.name} categories`}
          ref={row}
        >
          {visible.map((c) => (
            <Link
              href={`/area/${area.slug}/${c.slug}/`}
              key={c.slug}
              scroll={false}
              data-photo={c.image}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") warmPhoto(c.image);
              }}
              onFocus={() => warmPhoto(c.image)}
              aria-current={selected === c.slug ? "page" : undefined}
            >
              {c.name}
            </Link>
          ))}
        </nav>
        {arrow("next")}
      </div>
    </section>
  );
}
