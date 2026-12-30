begin;
create table if not exists public.shop_visit_days (
  day date not null,
  visitor uuid not null,
  views bigint not null default 1,
  diablo bigint not null default 0,
  poe bigint not null default 0,
  primary key(day,visitor)
);
alter table public.shop_visit_days enable row level security;
revoke all on public.shop_visit_days from public,anon,authenticated;
create or replace function public.record_shop_view(visitor_key uuid, screen text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if visitor_key is null or screen is null or screen not in ('home','board','diablo','poe','inquiry') then
    raise exception 'invalid view';
  end if;
  insert into public.shop_visit_days as t(day,visitor,diablo,poe)
  values ((now() at time zone 'Asia/Seoul')::date,visitor_key,(screen='diablo')::int,(screen='poe')::int)
  on conflict(day,visitor) do update set views=t.views+1,diablo=t.diablo+excluded.diablo,poe=t.poe+excluded.poe;
end;
$$;
revoke all on function public.record_shop_view(uuid,text) from public;
grant execute on function public.record_shop_view(uuid,text) to anon,authenticated;
create or replace function public.shop_daily_stats(days_back integer)
returns table(day date,visitors bigint,views bigint,diablo bigint,poe bigint,rooms bigint,orders bigint)
language plpgsql stable security definer set search_path='' as $$
declare today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if not exists(select 1 from public.inquiry_staff s where s.user_id=auth.uid()) then
    raise exception 'staff required' using errcode='42501';
  end if;
  if days_back is null or days_back not in (7,30) then raise exception 'invalid range'; end if;
  return query
  with visits as (
    select v.day d,count(*) n,sum(v.views)::bigint views,sum(v.diablo)::bigint diablo,sum(v.poe)::bigint poe
    from public.shop_visit_days v where v.day between today-days_back+1 and today group by v.day
  ), chats as (
    select (m.created_at at time zone 'Asia/Seoul')::date d,count(distinct (m.game,m.customer)) n,
      count(*) filter(where split_part(m.body,chr(10),1) in ('POE2 주문','디아블로4 주문','디아블로 주문')
        and position(chr(10)||chr(10)||'주문 정보'||chr(10) in m.body)>0) norders
    from public.inquiry_messages m where m.sender=m.customer and m.payment_for is null
      and m.created_at >= ((today-days_back+1)::timestamp at time zone 'Asia/Seoul')
    group by 1
  )
  select today-i,coalesce(v.n,0),coalesce(v.views,0),coalesce(v.diablo,0),coalesce(v.poe,0),coalesce(c.n,0),coalesce(c.norders,0)
  from generate_series(0,days_back-1) i left join visits v on v.d=today-i left join chats c on c.d=today-i order by i;
end;
$$;
revoke all on function public.shop_daily_stats(integer) from public,anon;
grant execute on function public.shop_daily_stats(integer) to authenticated;
commit;
