begin;
create table if not exists public.shop_live_visits (
  visitor uuid primary key,
  screen text not null,
  seen_at timestamptz not null
);
create index if not exists shop_live_seen on public.shop_live_visits(seen_at);
alter table public.shop_live_visits enable row level security;
revoke all on public.shop_live_visits from public, anon, authenticated;

create or replace function public.touch_shop_visit(visitor_key uuid, screen_name text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if visitor_key is null or screen_name is null or screen_name not in ('home','board','diablo','poe','inquiry') then
    raise exception 'invalid visit';
  end if;
  delete from public.shop_live_visits where seen_at < now()-interval '3 minutes';
  insert into public.shop_live_visits(visitor,screen,seen_at) values(visitor_key,screen_name,clock_timestamp())
  on conflict(visitor) do update set screen=excluded.screen,seen_at=excluded.seen_at;
end;
$$;
revoke all on function public.touch_shop_visit(uuid,text) from public;
grant execute on function public.touch_shop_visit(uuid,text) to anon, authenticated;

create or replace function public.shop_live_counts()
returns table(visitors bigint,diablo bigint,poe bigint)
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select 1 from public.inquiry_staff s where s.user_id=auth.uid()) then
    raise exception 'staff required' using errcode='42501';
  end if;
  return query select count(*), count(*) filter(where screen='diablo'), count(*) filter(where screen='poe')
    from public.shop_live_visits where seen_at >= now()-interval '65 seconds';
end;
$$;
revoke all on function public.shop_live_counts() from public,anon;
grant execute on function public.shop_live_counts() to authenticated;
commit;
