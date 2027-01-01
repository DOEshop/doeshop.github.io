begin;
create extension if not exists pg_cron;

create or replace function public.touch_shop_visit(visitor_key uuid, screen_name text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if visitor_key is null or screen_name is null or screen_name not in ('home','board','diablo','poe','inquiry') then
    raise exception 'invalid visit';
  end if;
  insert into public.shop_live_visits(visitor,screen,seen_at) values(visitor_key,screen_name,clock_timestamp())
  on conflict(visitor) do update set screen=excluded.screen,seen_at=excluded.seen_at;
end;
$$;

create or replace function public.report_inquiry_presence(page_id uuid, tick bigint, view_name text)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid();
begin
 if uid is null or page_id is null or tick is null or view_name is null or view_name not in ('away','site','diablo','poe') then raise exception 'invalid presence'; end if;
 insert into public.inquiry_presence as p(customer,page,seq,state,seen) values(uid,page_id,tick,view_name,clock_timestamp())
 on conflict(customer,page) do update set seq=excluded.seq,state=excluded.state,seen=excluded.seen where p.seq<excluded.seq;
end; $$;

select cron.schedule('doeshop-presence-cleanup','*/5 * * * *',$job$
 delete from public.shop_live_visits where seen_at < now()-interval '3 minutes';
 delete from public.inquiry_presence where seen < now()-interval '3 minutes';
$job$);
commit;
