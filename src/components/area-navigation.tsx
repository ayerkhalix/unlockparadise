import Link from "next/link";
import { CategoryReturn } from "./category-return";
export function AreaNavigation({
  area,
  categories,
  selected,
}: {
  area: { slug: string; name: string };
  categories: { slug: string; name: string }[];
  selected?: string;
}) {
  const page = Math.floor(categories.findIndex((c) => c.slug === selected) / 6);
  return (
    <nav className="area-navigation" aria-label={`${area.name} categories`}>
      <CategoryReturn
        name={area.name}
        href={`/?map_area=${area.slug}${page > 0 ? `&map_page=${page}` : ""}#palawan-map`}
      />
      <div className="area-navigation__categories">
        {categories.map((c) => (
          <Link
            href={`/area/${area.slug}/${c.slug}/`}
            key={c.slug}
            aria-current={selected === c.slug ? "page" : undefined}
          >
            {c.name}
          </Link>
        ))}
      </div>
    </nav>
  );
}
