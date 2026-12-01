begin;

create function private.admin_archive_place(pid uuid, expected_updated_at timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if private.is_staff() is not true then
    raise exception 'MFA content permission required' using errcode = '42501';
  end if;

  update public.places
  set status = 'archived'
  where id = pid and updated_at = expected_updated_at and status <> 'archived';

  if not found then
    raise exception 'Place changed' using errcode = 'PT409';
  end if;
  return pid;
end;
$$;

create function public.admin_archive_place(pid uuid, expected_updated_at timestamptz)
returns uuid language sql volatile security invoker set search_path = '' as $$
  select private.admin_archive_place($1, $2)
$$;

revoke all on function private.admin_archive_place(uuid, timestamptz),
  public.admin_archive_place(uuid, timestamptz) from public, anon, authenticated;
grant execute on function private.admin_archive_place(uuid, timestamptz),
  public.admin_archive_place(uuid, timestamptz) to authenticated;

commit;
