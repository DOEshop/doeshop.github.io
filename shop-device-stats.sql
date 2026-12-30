begin;

alter table public.shop_visit_days add column if not exists device_type text;
alter table public.shop_live_visits add column if not exists device_type text;

create or replace function public.classify_shop_visit() returns trigger
language plpgsql set search_path = '' as $$
declare kind text := nullif(current_setting('request.headers', true),'')::jsonb ->> 'x-shop-device';
begin
  if kind in ('mobile','pc') then new.device_type := kind; end if;
  return new;
end;
$$;

create or replace trigger shop_daily_device before insert on public.shop_visit_days
for each row execute function public.classify_shop_visit();
create or replace trigger shop_live_device before insert or update on public.shop_live_visits
for each row execute function public.classify_shop_visit();

create or replace function public.shop_live_devices()
returns table(screen text, mobile bigint, pc bigint, unclassified bigint)
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select 1 from public.inquiry_staff where user_id=auth.uid()) then
    raise exception 'staff required' using errcode='42501';
  end if;
  return query select v.screen, count(*) filter(where v.device_type='mobile'),
    count(*) filter(where v.device_type='pc'), count(*) filter(where v.device_type is null)
    from public.shop_live_visits v where v.seen_at >= now()-interval '65 seconds' group by v.screen;
end;
$$;

create or replace function public.shop_daily_device_stats(days_back integer)
returns table(day date, visitors bigint, views bigint, diablo bigint, poe bigint, rooms bigint,
  orders bigint, mobile bigint, pc bigint, unclassified bigint)
language sql stable security definer set search_path='' as $$
  select s.*, d.mobile, d.pc, s.visitors-d.mobile-d.pc
  from public.shop_daily_stats(days_back) s
  cross join lateral (select count(*) filter(where v.device_type='mobile') mobile,
    count(*) filter(where v.device_type='pc') pc from public.shop_visit_days v where v.day=s.day) d
  order by s.day desc;
$$;

revoke all on function public.classify_shop_visit() from public,anon,authenticated;
revoke all on function public.shop_live_devices(),public.shop_daily_device_stats(integer) from public,anon;
grant execute on function public.shop_live_devices(),public.shop_daily_device_stats(integer) to authenticated;
notify pgrst,'reload schema';
commit;
