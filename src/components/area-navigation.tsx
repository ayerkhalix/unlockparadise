"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { type CSSProperties, useLayoutEffect, useRef } from "react";
import { CategoryReturn } from "./category-return";

type Term = { slug: string; name: string };

export function AreaNavigation({
  area,
  categories,
}: {
  area: Term & { description?: string | null };
  categories: (Term & { available: boolean; image?: string })[];
}) {
  const selected = useParams<{ category?: string[] }>().category?.[0];
  const current = categories.find((c) => c.slug === selected);
  const visible = categories.filter((c) => c.available);
  const page = Math.floor(visible.findIndex((c) => c.slug === selected) / 6);
  const row = useRef<HTMLElement>(null);
  const mounted = useRef(false);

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
          behavior: animate ? "smooth" : "instant",
        });
    };
    reveal(
      mounted.current &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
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
        style={
          current?.image
            ? ({
                "--upd-feed-hero": `url('${current.image}')`,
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
            aria-current={selected === c.slug ? "page" : undefined}
          >
            {c.name}
          </Link>
        ))}
      </nav>
    </section>
  );
}
