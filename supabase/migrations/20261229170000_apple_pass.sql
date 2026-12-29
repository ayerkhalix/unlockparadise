begin;
alter table public.subscriptions
  drop constraint subscriptions_provider_check,
  add constraint subscriptions_provider_check check (provider in ('paymongo','xendit','legacy','manual','apple')),
  drop constraint subscriptions_kind_check,
  add constraint subscriptions_kind_check check (kind in ('once','subscription','manual','apple_pass')),
  add constraint apple_pass_provider check ((kind = 'apple_pass') = (provider is not distinct from 'apple'));

-- Only the server can submit transactions verified against Apple's production certificate chain.
create function public.record_apple_pass(customer uuid,receipt_id text,product_plan text,purchased timestamptz,refunded boolean)
returns timestamptz language plpgsql security invoker set search_path='' as $$
declare
  receipt_key text := 'apple:' || receipt_id;
  sub public.subscriptions;
  duration integer;
  end_date timestamptz;
begin
  if customer is null or receipt_id is null or receipt_id !~ '^[0-9]{1,32}$'
     or purchased is null or purchased > now() + interval '1 minute' or refunded is null then
    raise exception 'Invalid Apple pass';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(receipt_key,0));
  select * into sub from public.subscriptions where provider_plan_id=receipt_key for update;
  if found then
    if sub.user_id<>customer or sub.provider is distinct from 'apple' or sub.plan_id is distinct from product_plan then
      raise exception 'Apple receipt mismatch';
    end if;
    if refunded then
      update public.entitlements set revoked_at=coalesce(revoked_at,now()) where subscription_id=sub.id;
      update public.subscriptions set status='refunded' where id=sub.id;
      return null;
    end if;
    if sub.status <> 'active' then return null; end if;
    return sub.paid_through;
  end if;
  select months into strict duration from public.membership_plans
    where id=product_plan and (id,months) in (('monthly',1),('quarterly',3),('yearly',12));
  -- Restore always uses the signed purchase date, never the restore date.
  end_date:=private.php_add_months(purchased,duration);
  insert into public.subscriptions(user_id,plan_id,kind,status,provider,provider_plan_id,paid_through)
    values(customer,product_plan,'apple_pass',case when refunded then 'refunded' else 'active' end,'apple',receipt_key,end_date)
    returning * into sub;
  if refunded then return null; end if;
  insert into public.entitlements(user_id,subscription_id,source,starts_at,expires_at,reason)
    values(customer,sub.id,'payment',purchased,end_date,'Verified App Store pass');
  return end_date;
end $$;
revoke all on function public.record_apple_pass(uuid,text,text,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.record_apple_pass(uuid,text,text,timestamptz,boolean) to service_role;
commit;
