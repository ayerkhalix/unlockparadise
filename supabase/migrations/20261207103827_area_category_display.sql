begin;

-- The absence of a row inherits the global category image and visibility.
create table public.area_category_display (
  area_id uuid not null references public.areas(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  visible boolean not null default true,
  media_id uuid references public.media(id) on delete set null,
  primary key (area_id, category_id)
);
create index area_category_display_category on public.area_category_display(category_id);
create index area_category_display_media on public.area_category_display(media_id) where media_id is not null;

alter table public.area_category_display enable row level security;
revoke all on public.area_category_display from public, anon, authenticated;
grant select on public.area_category_display to anon, authenticated;
grant insert, update on public.area_category_display to authenticated;
grant all on public.area_category_display to service_role;

create policy area_category_display_read on public.area_category_display
for select to anon, authenticated using (
  (select private.is_staff())
  or exists (select 1 from public.areas a where a.id = area_id and a.visible)
);
create policy area_category_display_write on public.area_category_display
for all to authenticated
using ((select private.is_staff()))
with check (
  (select private.is_staff())
  and (media_id is null or exists (
    select 1 from public.media m where m.id = media_id
      and m.bucket = 'destination-public' and m.status in ('ready', 'legacy')
  ))
);

commit;
