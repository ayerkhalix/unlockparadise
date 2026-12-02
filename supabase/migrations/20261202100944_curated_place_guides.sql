-- Staff working drafts are separate from published Places.
create table public.place_working_drafts (
  place_id uuid primary key references public.places(id) on delete cascade,
  body jsonb not null check (jsonb_typeof(body) = 'object'),
  base_updated_at timestamptz not null,
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.place_working_drafts enable row level security;
revoke all on public.place_working_drafts from public, anon, authenticated;
grant select on public.place_working_drafts to authenticated;
create policy place_working_drafts_staff_read on public.place_working_drafts
  for select to authenticated using ((select private.is_staff()));

alter table public.place_details
  add column primary_category_id uuid references public.categories(id) on delete set null,
  add column guide_facts jsonb not null default '{}' check (jsonb_typeof(guide_facts) = 'object' and length(guide_facts::text) <= 25000),
  add column guide_display jsonb not null default '{}' check (jsonb_typeof(guide_display) = 'object' and length(guide_display::text) <= 2048),
  add column travel_legs jsonb not null default '[]' check (jsonb_typeof(travel_legs) = 'array' and jsonb_array_length(travel_legs) <= 20);

alter function private.admin_save_place(uuid, jsonb) rename to admin_save_place_before_curated_guides;
revoke all on function private.admin_save_place_before_curated_guides(uuid, jsonb) from public, anon, authenticated, service_role;

create function private.admin_save_place(pid uuid, body jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  live public.places%rowtype;
  working public.place_working_drafts%rowtype;
  result_id uuid;
  expected timestamp with time zone;
begin
  if not private.is_staff() then raise insufficient_privilege; end if;
  if pid is not null then
    select * into strict live from public.places where id=pid for update;
    select * into working from public.place_working_drafts where place_id=pid;
    expected := (body->>'expected_updated_at')::timestamptz;
    if (expected is not null and live.updated_at is distinct from expected)
       or (working.place_id is not null and (
          working.updated_at is distinct from (body->>'expected_draft_updated_at')::timestamptz
          or working.base_updated_at is distinct from live.updated_at
       ))
       or (working.place_id is null and body->>'expected_draft_updated_at' is not null) then
      raise exception 'Place or draft changed' using errcode='PT409';
    end if;
    if live.status in ('publish', 'archived') and body->>'status' = 'draft' then
      insert into public.place_working_drafts(place_id,body,base_updated_at)
        values (pid, body - 'expected_draft_updated_at', live.updated_at)
      on conflict (place_id) do update
        set body=excluded.body, base_updated_at=excluded.base_updated_at, updated_at=clock_timestamp();
      return pid;
    end if;
  end if;

  result_id := private.admin_save_place_before_curated_guides(pid, body);
  if body ? 'primary_category_id' and body->>'primary_category_id' is not null and not exists(
    select 1 from public.place_categories where place_id=result_id and category_id=(body->>'primary_category_id')::uuid
  ) then raise exception 'Choose an assigned category' using errcode='22023'; end if;
  if body ?| array['guide_facts','guide_display','travel_legs','primary_category_id'] then
    update public.place_details
    set guide_facts=coalesce(body->'guide_facts',guide_facts),
        guide_display=coalesce(body->'guide_display',guide_display),
        travel_legs=coalesce(body->'travel_legs',travel_legs),
        primary_category_id=case when body ? 'primary_category_id' then (body->>'primary_category_id')::uuid else primary_category_id end
    where place_id=result_id;
  end if;
  update public.place_details d set primary_category_id=null
  where d.place_id=result_id and d.primary_category_id is not null and not exists(
    select 1 from public.place_categories c where c.place_id=result_id and c.category_id=d.primary_category_id
  );
  if body ? 'recommendations' then
    perform private.save_recommendations(result_id, body->'recommendations');
  end if;
  delete from public.place_working_drafts where place_id=result_id;
  return result_id;
end $$;

revoke all on function private.admin_save_place(uuid,jsonb) from public,anon;
grant execute on function private.admin_save_place(uuid,jsonb) to authenticated,service_role;
create or replace function public.admin_save_place(pid uuid,body jsonb) returns uuid
language sql volatile security invoker set search_path='' as $$ select private.admin_save_place($1,$2) $$;

create function private.discard_place_working_draft(pid uuid, revision timestamptz) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not private.is_staff() then raise insufficient_privilege; end if;
  perform 1 from public.places where id=pid for update;
  delete from public.place_working_drafts where place_id=pid and updated_at=revision;
  if not found then raise exception 'Place draft changed' using errcode='PT409'; end if;
end $$;
create function public.discard_place_working_draft(pid uuid, revision timestamptz) returns void
language sql volatile security invoker set search_path='' as $$ select private.discard_place_working_draft($1,$2) $$;
revoke all on function public.discard_place_working_draft(uuid,timestamptz), private.discard_place_working_draft(uuid,timestamptz) from public,anon;
grant execute on function public.discard_place_working_draft(uuid,timestamptz), private.discard_place_working_draft(uuid,timestamptz) to authenticated;


-- Preserve validation for existing cards and allow public tour contact details.
alter table public.place_details drop constraint nearby_places_valid;
alter function private.valid_nearby_places(jsonb) rename to valid_nearby_places_base;
create function private.valid_nearby_places(items jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare
  item jsonb;
  reduced jsonb := '[]';
begin
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 6 then return false; end if;
  for item in select * from jsonb_array_elements(items) loop
    if jsonb_typeof(item) <> 'object' then return false; end if;
    if item ?| array['contact_phone','booking_url'] then
      if item->>'kind' is distinct from 'tour' then return false; end if;
      if item ? 'contact_phone' and (
         jsonb_typeof(item->'contact_phone') <> 'string'
         or (item->>'contact_phone') !~ '^[+]?[0-9 ()-]{7,30}$'
         or length(regexp_replace(item->>'contact_phone','[^0-9]','','g')) < 7
      ) then return false; end if;
      if item ? 'booking_url' and (
         jsonb_typeof(item->'booking_url') <> 'string'
         or length(item->>'booking_url') > 2048
         or (item->>'booking_url') !~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?([/?#].*)?$'
         or (item->>'booking_url') ~ '[[:space:]]'
         or strpos(item->>'booking_url',chr(92)) > 0
      ) then return false; end if;
    end if;
    item := item - 'contact_phone' - 'booking_url';
    if item->>'kind' = 'tour' then item := jsonb_set(item,'{kind}','"activity"'); end if;
    reduced := reduced || jsonb_build_array(item);
  end loop;
  return private.valid_nearby_places_base(reduced);
exception when others then return false;
end $$;
revoke all on function private.valid_nearby_places(jsonb) from public,anon;
grant execute on function private.valid_nearby_places(jsonb) to authenticated,service_role;
alter table public.place_details add constraint nearby_places_valid check (private.valid_nearby_places(nearby_places));


-- Use the existing ordered category records and a single curated tile photo.
create function private.update_place_category(cid uuid, body jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare tile uuid;
begin
  if not private.is_staff() then raise insufficient_privilege; end if;
  update public.categories
  set name=body->>'name', description=body->>'description',
    display_order=coalesce((body->>'display_order')::integer,display_order)
  where id=cid;
  if not found then raise exception 'Category is unavailable' using errcode='PT404'; end if;
  if body ? 'tile_media_id' then
    tile := (body->>'tile_media_id')::uuid;
    if tile is not null and not exists(
      select 1 from public.media where id=tile and bucket='destination-public' and status in ('ready','legacy') for share
    ) then raise exception 'Use a verified public image' using errcode='22023'; end if;
    delete from public.taxonomy_media where category_id=cid;
    if tile is not null then
      insert into public.taxonomy_media(category_id,media_id) values (cid,tile);
    end if;
  end if;
  return cid;
end $$;
create function public.update_place_category(cid uuid, body jsonb) returns uuid
language sql volatile security invoker set search_path='' as $$ select private.update_place_category($1,$2) $$;
revoke all on function public.update_place_category(uuid,jsonb), private.update_place_category(uuid,jsonb) from public,anon;
grant execute on function public.update_place_category(uuid,jsonb), private.update_place_category(uuid,jsonb) to authenticated;
