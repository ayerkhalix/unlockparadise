begin;

alter table public.traveler_preferences alter column public_badges set default true;

alter table public.merch_brands
  add column image_media_id uuid references public.media(id) on delete set null,
  add column display_label text check (length(btrim(display_label)) between 1 and 80);
create index merch_brand_image on public.merch_brands(image_media_id) where image_media_id is not null;
grant update (image_media_id, display_label) on public.merch_brands to authenticated;
create policy brand_edit on public.merch_brands for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create function private.validate_merch_brand_image() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.image_media_id is not null and not exists (
    select 1 from public.media m where m.id=new.image_media_id and m.bucket='destination-public'
      and m.status='ready' and m.mime_type in ('image/jpeg','image/png','image/webp')
  ) then
    raise invalid_parameter_value using message='Choose a ready public image for this brand.';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_merch_brand_image() from public,anon,authenticated;
create trigger validate_merch_brand_image before insert or update of image_media_id on public.merch_brands
  for each row execute function private.validate_merch_brand_image();

alter table private.push_devices add column custom_sound boolean not null default false;

create or replace function private.push_account(action text, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  owner uuid := auth.uid();
  target uuid := nullif(payload->>'trip_id','')::uuid;
  installation uuid := nullif(payload->>'installation_id','')::uuid;
  stop uuid := nullif(payload->>'active_stop_id','')::uuid;
  local_day date := (now() at time zone 'Asia/Manila')::date;
begin
  if owner is null then raise insufficient_privilege; end if;
  if target is not null then
    if not private.has_premium() then raise insufficient_privilege; end if;
    if not exists (select 1 from public.itineraries t where t.id=target and t.user_id=owner) then
      raise no_data_found;
    end if;
  end if;

  case action
    when 'status' then null;
    when 'preferences' then
      insert into private.push_accounts(user_id) values(owner) on conflict do nothing;
      update private.push_accounts a set
        trip_reminders=coalesce((payload->>'trip_reminders')::boolean,a.trip_reminders),
        inspiration=coalesce((payload->>'inspiration')::boolean,a.inspiration),
        inspiration_consented_at=case
          when (payload->>'inspiration')::boolean then coalesce(a.inspiration_consented_at,now())
          when (payload->>'inspiration')::boolean=false then null
          else a.inspiration_consented_at end
        where a.user_id=owner;
    when 'open' then
      update private.push_deliveries d set opened_at=now()
        where d.id=(payload->>'delivery_id')::uuid and d.user_id=owner and d.opened_at is null
          and d.created_at>=now()-interval '2 days';
    when 'register' then
      perform pg_advisory_xact_lock(hashtextextended(payload->>'token',72042));
      delete from private.push_devices d where d.token=payload->>'token' and d.installation_id<>installation;
      -- The random installation ID lets the same phone replace its previous account binding.
      insert into private.push_devices(installation_id,user_id,token,platform,custom_sound)
      values(installation,owner,payload->>'token',payload->>'platform',coalesce((payload->>'custom_sound')::boolean,false))
      on conflict (installation_id) do update set
        user_id=excluded.user_id, token=excluded.token, platform=excluded.platform, custom_sound=excluded.custom_sound, last_seen=now();
    when 'unregister' then
      delete from private.push_devices d where d.installation_id=installation and d.user_id=owner;
    when 'trip' then
      if target is null then raise invalid_parameter_value; end if;
      if stop is not null and not exists (
        select 1 from public.itinerary_items i
        join public.itinerary_days d on d.id=i.day_id
        join public.itineraries t on t.id=i.itinerary_id
        where i.id=stop and t.id=target and i.end_time is not null
          and t.start_date+d.day_number-1=local_day
          and (now() at time zone 'Asia/Manila')::time < i.end_time
      ) then
        raise invalid_parameter_value using message='Choose a timed stop on today’s itinerary.';
      end if;
      insert into private.push_trips(trip_id) values(target) on conflict do nothing;
      update private.push_trips t set
        enabled=coalesce((payload->>'enabled')::boolean,t.enabled),
        lead_minutes=case when payload ? 'lead_minutes' then (payload->>'lead_minutes')::integer else t.lead_minutes end,
        checklist=coalesce((payload->>'checklist')::boolean,t.checklist),
        finished_stop_id=case when (payload->>'finish_stop')::boolean and t.active_stop_id is not null then t.active_stop_id else t.finished_stop_id end,
        active_stop_id=case when (payload->>'finish_stop')::boolean then null when payload ? 'active_stop_id' then stop else t.active_stop_id end,
        snoozed_until=case when (payload->>'snooze')::boolean then now()+interval '15 minutes' else t.snoozed_until end
        where t.trip_id=target;
      if (payload->>'enabled')::boolean then
        insert into private.push_accounts(user_id,trip_reminders) values(owner,true)
        on conflict (user_id) do update set trip_reminders=true;
      end if;
    else raise invalid_parameter_value;
  end case;
  return private.push_settings(owner,target);
end;
$$;

create or replace function public.push_claim(take integer, checked_at timestamptz)
returns table(delivery_id uuid, token text, kind text, title text, body text, data jsonb, expires_at timestamptz)
language plpgsql security definer set search_path='' as $$
begin
  -- Only one dispatch claims at a time. An interrupted request is marked uncertain,
  -- because Expo may have accepted it before the worker lost its connection.
  if not pg_try_advisory_xact_lock(72042,1) then return; end if;
  update private.push_deliveries set status='uncertain',error_code='worker_interrupted',updated_at=checked_at
    where status='sending' and created_at<checked_at-interval '3 minutes';
  update private.push_deliveries set status='uncertain',error_code='receipt_expired',updated_at=checked_at
    where status='submitted' and updated_at<checked_at-interval '24 hours';
  update private.push_campaigns c set state='complete' where c.state='scheduled' and c.expires_at<=checked_at;
  delete from private.push_deliveries where created_at<checked_at-interval '90 days';

  return query
  with events as (
    select r.owner,r.trip,r.event_key,r.kind,r.title,r.body,r.due_at,r.expires_at,null::uuid as campaign_id,
      jsonb_strip_nulls(jsonb_build_object('type','trip','owner',r.owner,'trip_id',r.trip,
        'day_id',r.day_id,'stop_id',r.stop_id,'expires_at',r.expires_at)) as data
    from private.push_trip_events(checked_at) r
    union all
    select a.owner,a.trip,'campaign:'||c.id,c.kind,c.title,c.body,c.scheduled_at,c.expires_at,c.id,
      jsonb_strip_nulls(
        case when a.trip is not null then jsonb_build_object('type','trip','owner',a.owner,'trip_id',a.trip,
          'day_id',a.day_id,'stop_id',a.stop_id,'expires_at',c.expires_at)
        else jsonb_build_object('type',case when c.audience='bucketlist' then 'bucketlist' else 'browse' end,
          'owner',a.owner,'area',area.slug,'category',case c.interest when 'beach' then 'beaches'
            when 'river' then 'rivers' when 'mountain' then 'mountain-hikes' when 'culture' then 'others'
            when 'food' then 'restaurants' when 'coffee' then 'coffee' end,'expires_at',c.expires_at) end
      )
    from private.push_campaigns c
    cross join lateral private.push_campaign_audience(c,checked_at) a
    left join public.areas area on area.id=c.area_id and area.visible
    where c.state='scheduled' and c.scheduled_at<=checked_at and c.expires_at>checked_at
  ), eligible as (
    select distinct on (e.owner) e.*,d.installation_id,d.token,d.custom_sound
    from events e
    cross join lateral private.push_current_device(e.owner,checked_at) d
    where d.installation_id is not null and not exists (
      select 1 from private.push_deliveries existing where existing.user_id=e.owner and existing.event_key=e.event_key
    )
    order by e.owner,case e.kind when 'trip_update' then 0 when 'stop_end' then 1 when 'next_stop' then 2
      when 'day' then 3 when 'countdown' then 4 when 'checklist' then 5 when 'test' then 6 else 7 end,e.due_at,e.event_key
  ), batch as materialized (
    select * from eligible order by expires_at,owner limit least(greatest(take,1),80)
  ), claimed as (
    insert into private.push_deliveries(event_key,user_id,installation_id,campaign_id,trip_id,kind,created_at,updated_at)
    select b.event_key,b.owner,b.installation_id,b.campaign_id,b.trip,b.kind,checked_at,checked_at
    from batch b on conflict (user_id,event_key) do nothing returning id,user_id,event_key
  )
  select c.id,b.token,b.kind,b.title,b.body,b.data||jsonb_build_object('delivery_id',c.id,'custom_sound',b.custom_sound),b.expires_at
  from claimed c join batch b on b.owner=c.user_id and b.event_key=c.event_key;
end;
$$;

commit;
