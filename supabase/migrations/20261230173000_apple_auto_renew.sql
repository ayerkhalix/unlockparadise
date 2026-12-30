begin;
-- A renewal chain has one subscription and one entitlement. Existing fixed passes
-- have independent IDs and can never be converted into a recurring charge.
alter table public.subscriptions
  drop constraint subscriptions_kind_check,
  drop constraint apple_pass_provider,
  add constraint subscriptions_kind_check check(kind in ('once','subscription','manual','apple_pass','apple_recurring')),
  add constraint apple_pass_provider check ((kind in ('apple_pass','apple_recurring')) = (provider is not distinct from 'apple'));

create function public.sync_apple_subscription(
  customer uuid, chain_id text, receipt_id text, product_plan text,
  purchased timestamptz, ends timestamptz, signed_at timestamptz,
  refunded boolean, renewal_enabled boolean, environment_name text
) returns timestamptz language plpgsql security invoker set search_path='' as $$
declare
  ledger_key text := 'apple:auto:' || environment_name || ':' || chain_id;
  sub public.subscriptions;
  metadata jsonb;
  next_status text;
begin
  if customer is null or receipt_id is null or chain_id is null
     or chain_id !~ '^[0-9]{1,32}$' or receipt_id !~ '^[0-9]{1,32}$'
     or purchased is null or ends is null or signed_at is null
     or purchased > now()+interval '1 minute' or signed_at > now()+interval '1 minute'
     or ends <= purchased or refunded is null or environment_name is null
     or environment_name not in ('Production','Sandbox')
     or product_plan is null or product_plan not in ('monthly','quarterly','yearly') then
    raise exception 'Invalid signed Apple renewal';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(ledger_key,0));
  select * into sub from public.subscriptions where provider_plan_id=ledger_key for update;
  if found then
    if sub.user_id<>customer or sub.kind<>'apple_recurring' then
      raise exception 'Different Explorer account owns this Apple purchase';
    end if;
    -- Preserve manual revocations even when a receipt is restored.
    if sub.status='revoked' or (sub.status<>'refunded' and exists(
      select 1 from public.entitlements where subscription_id=sub.id and revoked_at is not null
    )) then return null; end if;
    -- A delayed refund for an older cycle cannot cancel a more recent renewal.
    if purchased < (sub.legacy_data->>'purchased')::timestamptz then return null; end if;
    if sub.legacy_data->>'receipt'=receipt_id then
      if sub.status in ('refunded','revoked') then return null; end if;
      if not refunded and signed_at <= (sub.legacy_data->>'signed')::timestamptz then
        return sub.paid_through;
      end if;
      renewal_enabled:=coalesce(renewal_enabled,(sub.legacy_data->>'renews')::boolean);
    elsif purchased = (sub.legacy_data->>'purchased')::timestamptz
       and signed_at <= (sub.legacy_data->>'signed')::timestamptz then
      return null;
    end if;
  end if;

  metadata:=jsonb_build_object('receipt',receipt_id,'purchased',purchased,
    'signed',signed_at,'renews',renewal_enabled,'environment',environment_name);
  next_status:=case when refunded then 'refunded' when ends<=now() then 'lapsed'
    when renewal_enabled=false then 'cancelled' else 'active' end;
  insert into public.subscriptions(user_id,plan_id,kind,status,provider,provider_plan_id,paid_through,legacy_data)
    values(customer,product_plan,'apple_recurring',next_status,'apple',ledger_key,ends,metadata)
    on conflict(provider_plan_id) do update set plan_id=excluded.plan_id,status=excluded.status,
      paid_through=excluded.paid_through,legacy_data=excluded.legacy_data,updated_at=now()
    returning * into sub;
  if refunded then
    update public.entitlements set revoked_at=coalesce(revoked_at,now()) where subscription_id=sub.id;
    return null;
  end if;
  insert into public.entitlements(user_id,subscription_id,source,starts_at,expires_at,reason)
    values(customer,sub.id,'payment',purchased,ends,'Verified Apple subscription')
    on conflict(subscription_id) do update set starts_at=excluded.starts_at,expires_at=excluded.expires_at,
      revoked_at=null where public.entitlements.user_id=customer;
  return ends;
end $$;
revoke all on function public.sync_apple_subscription(uuid,text,text,text,timestamptz,timestamptz,timestamptz,boolean,boolean,text) from public,anon,authenticated;
grant execute on function public.sync_apple_subscription(uuid,text,text,text,timestamptz,timestamptz,timestamptz,boolean,boolean,text) to service_role;
commit;
