begin;

create table private.push_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  trip_reminders boolean not null default false,
  inspiration boolean not null default false,
  inspiration_consented_at timestamptz
);
create table private.push_devices (
  installation_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique check (
    length(token) <= 128 and token ~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$'
  ),
  platform text not null check (platform in ('android','ios')),
  last_seen timestamptz not null default now()
);
create index push_devices_owner on private.push_devices(user_id, last_seen desc);

create table private.push_trips (
  trip_id uuid primary key references public.itineraries(id) on delete cascade,
  enabled boolean not null default false,
  lead_minutes integer check (lead_minutes in (30,60,180)),
  checklist boolean not null default true,
  active_stop_id uuid references public.itinerary_items(id) on delete set null,
  finished_stop_id uuid references public.itinerary_items(id) on delete set null,
  snoozed_until timestamptz
);
create table private.push_limits (
  singleton boolean primary key default true check (singleton),
  weekly_promotions integer not null default 2 check (weekly_promotions in (2,3))
);
insert into private.push_limits default values;

create table private.push_campaigns (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('promotion','trip_update','test')),
  title text not null check (length(btrim(title)) between 1 and 70),
  body text not null check (length(btrim(body)) between 1 and 180),
  audience text not null default 'all' check (audience in ('all','area','bucketlist','interest')),
  area_id uuid references public.areas(id) on delete restrict,
  interest text check (interest in ('beach','river','mountain','culture','food','coffee')),
  place_id uuid references public.places(id) on delete restrict,
  verification text not null default '' check (length(verification) <= 300),
  state text not null default 'draft' check (state in ('draft','scheduled','complete','cancelled')),
  scheduled_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  check (kind <> 'trip_update' or (place_id is not null and length(btrim(verification)) >= 5)),
  check (kind <> 'promotion' or audience not in ('area','bucketlist') or area_id is not null),
  check (kind <> 'promotion' or audience <> 'interest' or interest is not null)
);
create index push_campaigns_due on private.push_campaigns(scheduled_at) where state='scheduled';

create table private.push_deliveries (
  id uuid primary key default gen_random_uuid(),
  event_key text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  installation_id uuid not null,
  campaign_id uuid references private.push_campaigns(id) on delete set null,
  trip_id uuid references public.itineraries(id) on delete set null,
  kind text not null,
  status text not null default 'sending' check (status in ('sending','submitted','accepted','failed','uncertain')),
  ticket_id text,
  opened_at timestamptz,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,event_key)
);
create index push_delivery_campaign on private.push_deliveries(campaign_id);
create index push_delivery_retention on private.push_deliveries(created_at);
create index push_delivery_promotion_limit on private.push_deliveries(user_id,created_at desc)
  where kind='promotion' and status in ('sending','submitted','accepted','uncertain');
create index push_delivery_receipts on private.push_deliveries(updated_at)
  where status='submitted';

-- These records are accessed through the narrow account, admin, and worker RPCs.
alter table private.push_accounts enable row level security;
alter table private.push_devices enable row level security;
alter table private.push_trips enable row level security;
alter table private.push_limits enable row level security;
alter table private.push_campaigns enable row level security;
alter table private.push_deliveries enable row level security;

create function private.push_settings(owner uuid, target uuid) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object(
    'trip_reminders',coalesce(a.trip_reminders,false),
    'inspiration',coalesce(a.inspiration,false),
    'trip',case when target is null then null else jsonb_build_object(
      'enabled',coalesce(t.enabled,false),
      'lead_minutes',t.lead_minutes,
      'checklist',coalesce(t.checklist,true),
      'active_stop_id',t.active_stop_id,
      'finished_stop_id',t.finished_stop_id,
      'snoozed_until',t.snoozed_until
    ) end
  )
  from (values (owner)) u(id)
  left join private.push_accounts a on a.user_id=u.id
  left join private.push_trips t on t.trip_id=target;
$$;

create function private.push_account(action text, payload jsonb) returns jsonb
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
      insert into private.push_devices(installation_id,user_id,token,platform)
      values(installation,owner,payload->>'token',payload->>'platform')
      on conflict (installation_id) do update set
        user_id=excluded.user_id, token=excluded.token, platform=excluded.platform, last_seen=now();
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

create function public.push_account(action text, payload jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select private.push_account(action,payload);
$$;
revoke all on function private.push_settings(uuid,uuid) from public,anon,authenticated;
revoke all on function private.push_account(text,jsonb),public.push_account(text,jsonb) from public,anon;
grant execute on function private.push_account(text,jsonb),public.push_account(text,jsonb) to authenticated;

-- Delivery is bound to the most recently active registered phone for each account.
create function private.push_current_device(owner uuid, checked_at timestamptz)
returns private.push_devices language sql stable set search_path='' as $$
  select d from private.push_devices d
  where d.user_id=owner and d.last_seen>checked_at-interval '60 days'
  order by d.last_seen desc,d.installation_id limit 1;
$$;

-- The worker has no user JWT. Apply the same paid validity rules as viewer_access.
create function private.push_trip_access(owner uuid, checked_at timestamptz)
returns boolean language sql stable set search_path='' as $$
  select exists (
    select 1 from public.entitlements e
    left join public.subscriptions s on s.id=e.subscription_id
    where e.user_id=owner and e.revoked_at is null and e.starts_at<=checked_at
      and (e.expires_at is null or e.expires_at>checked_at)
      and (e.source in ('manual','legacy') or (s.status in ('active','cancelled') and s.paid_through>checked_at))
  ) or exists (select 1 from public.user_roles where user_id=owner and role in ('admin','editor'));
$$;

revoke all on function private.push_current_device(uuid,timestamptz),
  private.push_trip_access(uuid,timestamptz) from public,anon,authenticated;


create function private.push_trip_events(checked_at timestamptz)
returns table(owner uuid, trip uuid, event_key text, kind text, title text, body text,
  day_id uuid, stop_id uuid, due_at timestamptz, expires_at timestamptz)
language sql stable set search_path='' as $$
  with local_clock as (
    select (checked_at at time zone 'Asia/Manila')::date as day
  ), enabled as (
    select t.id,t.user_id,t.start_date,t.end_date,r.checklist,r.lead_minutes,r.active_stop_id,r.finished_stop_id,r.snoozed_until
    from private.push_trips r
    join public.itineraries t on t.id=r.trip_id
    join private.push_accounts a on a.user_id=t.user_id
    cross join local_clock l
    where r.enabled and a.trip_reminders and t.start_date<=l.day+3
      and t.end_date>=l.day and private.push_trip_access(t.user_id,checked_at)
  ), nearby_days as (
    select t.*,d.id as day_id,d.day_number,t.start_date+d.day_number-1 as visit_date
    from enabled t join public.itinerary_days d on d.itinerary_id=t.id
    cross join local_clock l
    where t.start_date+d.day_number-1 between l.day and l.day+1
  ), day_summary as (
    select d.id,d.user_id,d.day_id,d.day_number,d.visit_date,min(i.start_time) as first_time,count(*) as stops
    from nearby_days d join public.itinerary_items i on i.day_id=d.day_id
    group by d.id,d.user_id,d.day_id,d.day_number,d.visit_date
  ), timed as (
    select d.id,d.user_id,d.day_id,i.id as stop_id,i.start_time,i.end_time,d.lead_minutes,d.active_stop_id,d.finished_stop_id,
      d.snoozed_until,
      (d.visit_date+i.start_time) at time zone 'Asia/Manila' as starts,
      (d.visit_date+i.end_time) at time zone 'Asia/Manila' as ends
    from nearby_days d join public.itinerary_items i on i.day_id=d.day_id
    where i.start_time is not null and i.end_time is not null
  ), reminders as (
    select t.user_id,t.id as trip_id,'countdown'::text as event_kind,
      'Your trip starts in 3 days'::text as title,'Open your itinerary to get ready for Palawan.'::text as body,
      null::uuid as day_id,null::uuid as stop_id,
      ((t.start_date-3)+time '09:00') at time zone 'Asia/Manila' as due_at,null::timestamptz as deadline,
      null::timestamptz as snoozed_until
    from enabled t
    union all
    select t.user_id,t.id,'checklist','Your trip is tomorrow',
      case when exists (
        select 1 from public.itinerary_items i join public.places p on p.id=i.place_id
        where i.itinerary_id=t.id and exists (select 1 from unnest(p.accessibility) mode where lower(mode)='boat')
      ) then 'Check your boarding details and pack a dry bag for your boat stop.'
      when exists (
        select 1 from public.itinerary_items i join public.place_categories pc on pc.place_id=i.place_id
        join public.categories c on c.id=pc.category_id
        where i.itinerary_id=t.id and c.slug='mountain-hikes'
      ) then 'Check trail access and pack water and sturdy shoes for your hike.'
      else 'Check your route, visit times, and what to pack before you leave.' end,
      null,null,((t.start_date-1)+time '18:00') at time zone 'Asia/Manila',null,null
    from enabled t where t.checklist
    union all
    select s.user_id,s.id,'day','Day '||s.day_number||' in Palawan',
      case when s.first_time is null then s.stops||' stops on your itinerary.'
      else 'Your first timed stop is at '||to_char(s.first_time,'FMHH12:MI AM')||'. '||
        s.stops||case when s.stops=1 then ' stop planned.' else ' stops planned.' end end,
      s.day_id,null,
      case when s.first_time is null then (s.visit_date+time '08:00') at time zone 'Asia/Manila'
        else ((s.visit_date+s.first_time) at time zone 'Asia/Manila')-interval '1 hour' end,
      (s.visit_date+s.first_time) at time zone 'Asia/Manila',null
    from day_summary s
    union all
    select s.user_id,s.id,'next_stop','Your next stop is at '||to_char(s.start_time,'FMHH12:MI AM'),
      'Open your itinerary for the stop and directions.',s.day_id,s.stop_id,
      s.starts-make_interval(mins=>s.lead_minutes),s.starts,s.snoozed_until
    from timed s where s.lead_minutes is not null and s.active_stop_id is distinct from s.stop_id
      and s.finished_stop_id is distinct from s.stop_id
      and not (s.lead_minutes=60 and exists (
        select 1 from day_summary f where f.day_id=s.day_id and f.first_time=s.start_time
      ))
    union all
    select s.user_id,s.id,'stop_end','Your stop ends at '||to_char(s.end_time,'FMHH12:MI AM'),
      'Open your itinerary to see what’s next.',
      s.day_id,s.stop_id,s.ends-interval '1 hour',s.ends,s.snoozed_until
    from timed s where s.active_stop_id=s.stop_id and s.ends-s.starts>interval '1 hour'
  ), ready as (
    select r.*,greatest(r.due_at,r.snoozed_until) as send_at
    from reminders r
    where r.due_at>=checked_at-interval '2 hours'
  )
  select r.user_id,r.trip_id,
    'trip:'||r.trip_id||':'||r.event_kind||':'||coalesce(r.stop_id,r.day_id,r.trip_id)||':'||extract(epoch from coalesce(r.deadline,r.due_at))::bigint,
    r.event_kind,r.title,r.body,r.day_id,r.stop_id,r.send_at,
    least(r.deadline,r.send_at+case when r.deadline is null then interval '2 hours' else interval '12 minutes' end)
  from ready r
  where r.send_at<=checked_at
    and checked_at<least(r.deadline,r.send_at+case when r.deadline is null then interval '2 hours' else interval '12 minutes' end);
$$;

create function private.push_campaign_audience(c private.push_campaigns, checked_at timestamptz)
returns table(owner uuid, trip uuid, day_id uuid, stop_id uuid)
language sql stable set search_path='' as $$
  select a.user_id,planned.trip,planned.day_id,planned.stop_id
  from private.push_accounts a
  left join lateral (
    select t.id as trip,d.id as day_id,i.id as stop_id
    from public.itinerary_items i
    join public.itinerary_days d on d.id=i.day_id
    join public.itineraries t on t.id=i.itinerary_id
    join private.push_trips r on r.trip_id=t.id and r.enabled
    where c.kind='trip_update' and i.place_id=c.place_id and t.user_id=a.user_id
      and t.start_date+d.day_number-1 >= (checked_at at time zone 'Asia/Manila')::date
    order by t.start_date+d.day_number-1,i.start_time,i.id
    limit 1
  ) planned on true
  where (private.push_current_device(a.user_id,checked_at)).installation_id is not null
    and (
      (c.kind='test' and a.user_id=c.author_id)
      or (c.kind='trip_update' and a.trip_reminders and planned.trip is not null
        and private.push_trip_access(a.user_id,checked_at))
      or (c.kind='promotion' and a.inspiration and a.inspiration_consented_at is not null
        and not exists (
          select 1 from private.push_trips r join public.itineraries t on t.id=r.trip_id
          where r.enabled and t.user_id=a.user_id
            and (checked_at at time zone 'Asia/Manila')::date between t.start_date and t.end_date
        )
        and (select count(*) from private.push_deliveries d where d.user_id=a.user_id and d.kind='promotion'
          and d.created_at>checked_at-interval '7 days' and d.status in ('sending','submitted','accepted','uncertain'))
          < (select weekly_promotions from private.push_limits where singleton)
        and (
          c.audience='all'
          or (c.audience='interest' and exists (
            select 1 from public.traveler_preferences p where p.user_id=a.user_id and c.interest=any(p.interests)
          ))
          or (c.audience='area' and exists (
            select 1 from public.itineraries t where t.user_id=a.user_id and t.area_id=c.area_id
          ))
          or (c.audience in ('area','bucketlist') and (
            select count(*) from public.member_places m
            join public.place_areas pa on pa.place_id=m.place_id and pa.area_id=c.area_id
            join public.places p on p.id=m.place_id and p.status='publish'
            where m.user_id=a.user_id and m.saved_at is not null
          )>=case when c.audience='bucketlist' then 3 else 1 end)
        )
      )
    );
$$;

create function private.push_admin(action text, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  target uuid := nullif(payload->>'id','')::uuid;
  campaign private.push_campaigns;
  send_at timestamptz;
  wall timestamp;
  settings jsonb;
begin
  if not private.is_admin() then raise insufficient_privilege; end if;
  if action='cap' then
    update private.push_limits set weekly_promotions=(payload->>'weekly_promotions')::integer where singleton;
  elsif action in ('save','preview','test','schedule') then
    if action in ('save','preview') then
      campaign.id:=coalesce(target,gen_random_uuid());
      campaign.kind:=payload->>'kind';
      campaign.author_id:=actor;
      campaign.title:=btrim(payload->>'title');
      campaign.body:=btrim(payload->>'body');
      campaign.audience:=coalesce(payload->>'audience','all');
      campaign.area_id:=nullif(payload->>'area_id','')::uuid;
      campaign.interest:=nullif(payload->>'interest','');
      campaign.place_id:=nullif(payload->>'place_id','')::uuid;
      campaign.verification:=coalesce(btrim(payload->>'verification'),'');
      if campaign.kind is null or campaign.kind not in ('promotion','trip_update') then
        raise invalid_parameter_value;
      end if;
      if campaign.area_id is not null and not exists (
        select 1 from public.areas a where a.id=campaign.area_id and a.visible
      ) then raise invalid_parameter_value using message='Choose a visible area.'; end if;
      if action='preview' then
        return jsonb_build_object('audience_count',(select count(*) from private.push_campaign_audience(campaign,now())));
      end if;
      insert into private.push_campaigns(id,author_id,kind,title,body,audience,area_id,interest,place_id,verification)
      values(campaign.id,actor,campaign.kind,campaign.title,campaign.body,campaign.audience,campaign.area_id,
        campaign.interest,campaign.place_id,campaign.verification)
      on conflict (id) do update set kind=excluded.kind,title=excluded.title,body=excluded.body,
        audience=excluded.audience,area_id=excluded.area_id,interest=excluded.interest,
        place_id=excluded.place_id,verification=excluded.verification
      where private.push_campaigns.state='draft' and private.push_campaigns.kind<>'test';
      if not found then raise serialization_failure using message='Only drafts can be edited.'; end if;
      return jsonb_build_object('id',campaign.id);
    end if;
    select * into campaign from private.push_campaigns
      where id=target and state='draft' and kind<>'test' for update;
    if not found then raise no_data_found; end if;
    if action='test' then
      if (private.push_current_device(actor,now())).installation_id is null then
        raise invalid_parameter_value using message='Enable notifications on your phone to send yourself a test.';
      end if;
      insert into private.push_campaigns(author_id,kind,title,body,state,scheduled_at,expires_at)
        values(actor,'test',left('Test · '||campaign.title,70),campaign.body,'scheduled',now(),now()+interval '15 minutes');
      return jsonb_build_object('id',campaign.id);
    end if;
    send_at:=coalesce((payload->>'scheduled_at')::timestamptz,now());
    if send_at<now()-interval '1 minute' or send_at>now()+interval '90 days' then
      raise invalid_parameter_value using message='Schedule within the next 90 days.';
    end if;
    if campaign.kind='promotion' then
      wall:=send_at at time zone 'Asia/Manila';
      if wall::time<time '09:00' then
        send_at:=(wall::date+time '09:00') at time zone 'Asia/Manila';
      elsif wall::time>=time '19:00' then
        send_at:=((wall::date+1)+time '09:00') at time zone 'Asia/Manila';
      end if;
    end if;
    update private.push_campaigns set state='scheduled',scheduled_at=send_at,
      expires_at=case when campaign.kind='promotion' then least(send_at+interval '4 hours',
        (((send_at at time zone 'Asia/Manila')::date)+time '19:00') at time zone 'Asia/Manila')
        else send_at+interval '4 hours' end
      where id=target;
    return jsonb_build_object('id',target,'scheduled_at',send_at);
  elsif action='cancel' then
    update private.push_campaigns set state='cancelled' where id=target and state in ('draft','scheduled');
    if not found then raise no_data_found; end if;
    return jsonb_build_object('id',target);
  elsif action<>'list' then raise invalid_parameter_value;
  end if;
  select jsonb_build_object(
    'weekly_promotions',(select weekly_promotions from private.push_limits where singleton),
    'areas',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'slug',a.slug) order by a.display_order,a.name)
      from public.areas a where a.visible),'[]'::jsonb),
    'campaigns',coalesce((select jsonb_agg(jsonb_build_object(
      'id',c.id,'kind',c.kind,'title',c.title,'body',c.body,'audience',c.audience,'area_id',c.area_id,
      'interest',c.interest,'place_id',c.place_id,'verification',c.verification,'state',c.state,
      'scheduled_at',c.scheduled_at,'created_at',c.created_at,
      'submitted',(select count(*) from private.push_deliveries d where d.campaign_id=c.id and d.status in ('submitted','accepted')),
      'opens',(select count(*) from private.push_deliveries d where d.campaign_id=c.id and d.opened_at is not null),
      'failed',(select count(*) from private.push_deliveries d where d.campaign_id=c.id and d.status in ('failed','uncertain'))
    ) order by c.created_at desc)
    from (select * from private.push_campaigns order by created_at desc limit 50) c),'[]'::jsonb)
  ) into settings;
  return settings;
end;
$$;

create function public.push_admin(action text, payload jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select private.push_admin(action,payload);
$$;
revoke all on function private.push_trip_events(timestamptz),
  private.push_campaign_audience(private.push_campaigns,timestamptz) from public,anon,authenticated;
revoke all on function private.push_admin(text,jsonb),public.push_admin(text,jsonb) from public,anon;
grant execute on function private.push_admin(text,jsonb),public.push_admin(text,jsonb) to authenticated;


create function public.push_claim(take integer, checked_at timestamptz)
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
    select distinct on (e.owner) e.*,d.installation_id,d.token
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
  select c.id,b.token,b.kind,b.title,b.body,b.data||jsonb_build_object('delivery_id',c.id),b.expires_at
  from claimed c join batch b on b.owner=c.user_id and b.event_key=c.event_key;
end;
$$;

create function public.push_receipts(take integer, checked_at timestamptz)
returns table(delivery_id uuid, ticket_id text)
language sql stable security definer set search_path='' as $$
  select d.id,d.ticket_id from private.push_deliveries d
  where d.status='submitted' and d.ticket_id is not null and d.updated_at<=checked_at-interval '15 minutes'
  order by d.updated_at limit least(greatest(take,1),300);
$$;

create function public.push_results(results jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
  result record;
  delivery private.push_deliveries;
begin
  for result in select * from jsonb_to_recordset(results)
    as r(id uuid,status text,ticket_id text,error_code text,token text) loop
    if result.status='retry' then
      -- A full HTTP 429 response has accepted no messages. The next claim may retry.
      delete from private.push_deliveries d where d.id=result.id and d.status='sending';
      continue;
    end if;
    if result.status not in ('submitted','accepted','failed','uncertain') then
      raise invalid_parameter_value;
    end if;
    update private.push_deliveries d set status=result.status,
      ticket_id=coalesce(result.ticket_id,d.ticket_id),error_code=result.error_code,updated_at=now()
      where d.id=result.id and (
        (d.status='sending' and result.status in ('submitted','failed','uncertain'))
        or (d.status='submitted' and result.status in ('accepted','failed'))
      ) returning * into delivery;
    if found and result.error_code='DeviceNotRegistered' then
      delete from private.push_devices d
        where d.installation_id=delivery.installation_id and d.user_id=delivery.user_id
          and (d.last_seen<=delivery.created_at or d.token=result.token);
    end if;
  end loop;
end;
$$;

revoke all on function public.push_claim(integer,timestamptz),public.push_receipts(integer,timestamptz),
  public.push_results(jsonb) from public,anon,authenticated;
grant execute on function public.push_claim(integer,timestamptz),public.push_receipts(integer,timestamptz),
  public.push_results(jsonb) to service_role;


create function private.configure_push_cron() returns bigint
language plpgsql security invoker set search_path='' as $$
declare
  worker_url text;
  worker_secret text;
begin
  select decrypted_secret into worker_url from vault.decrypted_secrets where name='push_worker_url';
  select decrypted_secret into worker_secret from vault.decrypted_secrets where name='push_worker_secret';
  if worker_url is null or worker_url !~ '^https://[A-Za-z0-9.-]+/api/internal/push/?$'
      or coalesce(length(worker_secret),0)<24 then
    raise invalid_parameter_value using message='Configure the push worker URL and secret in Vault.';
  end if;

  return cron.schedule('unlock-paradise-push','* * * * *',$job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name='push_worker_url'),
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='push_worker_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 25000
    );
  $job$);
end;
$$;

revoke all on function private.configure_push_cron() from public,anon,authenticated,service_role;

commit;
