begin;

create function private.admin_delete_product(
  pid integer, confirm_slug text, expected_version integer
) returns void language plpgsql security definer set search_path = '' as $$
declare
  product public.merch_products;
begin
  if private.is_admin() is not true then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  select * into product
    from public.merch_products where id = pid for update nowait;
  if not found then
    raise exception 'Product not found' using errcode = 'PT404';
  end if;
  if product.slug is distinct from confirm_slug
    or product.version is distinct from expected_version then
    raise exception 'Product changed' using errcode = 'PT409';
  end if;

  if exists (select 1 from public.merch_order_items where product_id = pid) then
    raise exception 'Product has order history' using errcode = '23503';
  end if;

  -- Checkout locks variants first. Fail immediately if one is in use so
  -- deleting a product does not wait on a checkout that needs the product row.
  perform 1 from public.merch_variants where product_id = pid
    order by id for update nowait;
  delete from public.merch_variants where product_id = pid;
  delete from public.merch_products where id = pid;
end;
$$;

create function public.admin_delete_product(
  pid integer, confirm_slug text, expected_version integer
) returns void language sql volatile security invoker set search_path = '' as $$
  select private.admin_delete_product($1, $2, $3)
$$;

revoke all on function
  private.admin_delete_product(integer, text, integer),
  public.admin_delete_product(integer, text, integer)
  from public, anon, authenticated;
grant execute on function
  private.admin_delete_product(integer, text, integer),
  public.admin_delete_product(integer, text, integer)
  to authenticated;

create trigger products_delete_audit after delete on public.merch_products
  for each row execute function private.audit_change();

commit;
