begin;

-- Keep the four existing catalogs on their current inheritance rules.
alter table public.areas
  add column categories_opt_in boolean not null default false,
  add column map_zoom numeric(4,2) not null default 13 check (map_zoom between 7 and 17),
  add column default_latitude numeric(12,9),
  add column default_longitude numeric(12,9),
  add column default_zoom numeric(4,2);
alter table public.areas alter column categories_opt_in set default true;
update public.areas set default_latitude = latitude, default_longitude = longitude,
  default_zoom = map_zoom where latitude is not null and longitude is not null;

-- Capture the first complete camera even when an area starts as a hidden draft.
create function private.remember_area_camera() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.default_latitude is not null then
    new.default_latitude := old.default_latitude;
    new.default_longitude := old.default_longitude;
    new.default_zoom := old.default_zoom;
  elsif new.latitude is not null and new.longitude is not null then
    new.default_latitude := new.latitude;
    new.default_longitude := new.longitude;
    new.default_zoom := new.map_zoom;
  else
    new.default_latitude := null;
    new.default_longitude := null;
    new.default_zoom := null;
  end if;
  return new;
end;
$$;
create trigger remember_area_camera before insert or update on public.areas
  for each row execute function private.remember_area_camera();

-- Municipal centers from PhilAtlas. Do not overwrite an existing editor's work.
insert into public.areas (slug, name, latitude, longitude, display_order, visible)
values ('busuanga','Busuanga',12.1332,119.9361,-2,true),
       ('coron','Coron',11.9988,120.2060,-1,true),
       ('balabac','Balabac',7.9866,117.0635,1,true)
on conflict (slug) do nothing;

-- Server-only aggregate. Include locked destinations without reading their guides.
-- Count a multi-area destination just once in its global category.
create function public.discovery_category_counts() returns jsonb
language sql stable security invoker set search_path = '' as $$
  with published as (
    select p.id, c.slug as category
    from public.places p
    join public.place_categories pc on pc.place_id = p.id
    join public.categories c on c.id = pc.category_id
    where p.status = 'publish' and 'destination' = any(p.listing_types)
      and p.title !~* '^\[test\]([[:space:]]|$)'
      and p.slug !~* '^browsing-[a-f0-9]{6,}(\M|-)'
  ), per_area as (
    select a.slug as area, p.category, count(*) as n
    from published p
    join public.place_areas pa on pa.place_id = p.id
    join public.areas a on a.id = pa.area_id
    group by a.slug, p.category
  ), counts as (
    select area, jsonb_object_agg(category,n) as categories from per_area group by area
  ), totals as (
    select category, count(*) as n from published group by category
  )
  select jsonb_build_object(
    'availability', coalesce((select jsonb_object_agg(area,categories) from counts),'{}'::jsonb),
    'categoryCounts', coalesce((select jsonb_object_agg(category,n) from totals),'{}'::jsonb)
  )
$$;
revoke all on function public.discovery_category_counts() from public, anon, authenticated;
grant execute on function public.discovery_category_counts() to service_role;

commit;
