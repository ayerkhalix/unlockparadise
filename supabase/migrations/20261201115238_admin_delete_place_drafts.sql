begin;

create function private.admin_delete_place_at_revision(
  pid uuid, confirm_slug text, expected_updated_at timestamptz
) returns void language plpgsql security definer set search_path = '' as $$
declare
  listing public.places;
begin
  if private.is_admin() is not true then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  select * into listing from public.places where id = pid for update;
  if not found then
    raise exception 'Place not found' using errcode = 'PT404';
  end if;
  if listing.slug is distinct from confirm_slug then
    raise exception 'Confirm the exact slug' using errcode = '22023';
  end if;
  if expected_updated_at is not null and listing.updated_at <> expected_updated_at then
    raise exception 'Place changed' using errcode = 'PT409';
  end if;
  if listing.status <> 'archived' and not (
    listing.status = 'draft' and listing.published_at is null and expected_updated_at is not null
  ) then
    raise exception 'Archive this Place before deletion' using errcode = 'PT412';
  end if;

  if exists (select 1 from public.member_places where place_id = pid)
    or exists (select 1 from public.reviews where place_id = pid)
    or exists (select 1 from public.profiles where featured_place_id = pid)
    or exists (select 1 from public.itinerary_items where place_id = pid)
    or exists (select 1 from public.place_recommendations
      where source_place_id = pid or recommended_place_id = pid)
  then
    raise exception 'Referenced Place: retain its archive' using errcode = '23503';
  end if;

  delete from public.places where id = pid;
end;
$$;

-- Preserve the archived-only behavior for older callers with no row revision.
create or replace function private.admin_delete_place(pid uuid, confirm_slug text)
returns void language sql volatile security invoker set search_path = '' as $$
  select private.admin_delete_place_at_revision($1, $2, null::timestamptz)
$$;

create function public.admin_delete_place_at_revision(
  pid uuid, confirm_slug text, expected_updated_at timestamptz
) returns void language sql volatile security invoker set search_path = '' as $$
  select private.admin_delete_place_at_revision($1, $2, $3)
$$;

revoke all on function
  private.admin_delete_place_at_revision(uuid, text, timestamptz),
  public.admin_delete_place_at_revision(uuid, text, timestamptz)
  from public, anon, authenticated;
grant execute on function
  private.admin_delete_place_at_revision(uuid, text, timestamptz),
  public.admin_delete_place_at_revision(uuid, text, timestamptz)
  to authenticated;

commit;
