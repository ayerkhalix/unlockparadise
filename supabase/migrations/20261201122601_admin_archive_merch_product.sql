begin;

create function private.admin_archive_product(pid integer, expected_version integer)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  if private.is_admin() is not true then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  update public.merch_products
  set status = 'archived', version = version + 1
  where id = pid and version = expected_version and status <> 'archived';

  if not found then
    raise exception 'Product changed' using errcode = 'PT409';
  end if;
  return pid;
end;
$$;

create function public.admin_archive_product(pid integer, expected_version integer)
returns integer language sql volatile security invoker set search_path = '' as $$
  select private.admin_archive_product($1, $2)
$$;

revoke all on function private.admin_archive_product(integer, integer),
  public.admin_archive_product(integer, integer) from public, anon, authenticated;
grant execute on function private.admin_archive_product(integer, integer),
  public.admin_archive_product(integer, integer) to authenticated;

commit;
