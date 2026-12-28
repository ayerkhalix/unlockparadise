begin;
alter table public.app_settings drop constraint app_settings_key_check,
  add constraint app_settings_key_check check (key in (
    'place_gate','review_write_level','review_moderation','avatar_moderation',
    'place_display','asset_descriptions','unlocking_soon'
  )),
  add constraint unlocking_soon_boolean check (key <> 'unlocking_soon' or jsonb_typeof(value) = 'boolean');
insert into public.app_settings(key,value) values ('unlocking_soon','true'::jsonb)
on conflict (key) do nothing;
commit;
