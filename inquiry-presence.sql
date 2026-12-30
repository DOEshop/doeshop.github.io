begin;
create table public.inquiry_presence (
 customer uuid not null, page uuid not null, seq bigint not null, state text not null,
 seen timestamptz not null, primary key(customer,page)
);
create index inquiry_presence_seen on public.inquiry_presence(seen);
alter table public.inquiry_presence enable row level security;
revoke all on public.inquiry_presence from public,anon,authenticated;
create function public.report_inquiry_presence(page_id uuid, tick bigint, view_name text)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid();
begin
 if uid is null or page_id is null or tick is null or view_name is null or view_name not in ('away','site','diablo','poe') then raise exception 'invalid presence'; end if;
 delete from public.inquiry_presence where seen < now()-interval '3 minutes';
 insert into public.inquiry_presence as p(customer,page,seq,state,seen) values(uid,page_id,tick,view_name,clock_timestamp())
 on conflict(customer,page) do update set seq=excluded.seq,state=excluded.state,seen=excluded.seen where p.seq<excluded.seq;
end; $$;
create function public.read_inquiry_presence() returns table(customer uuid, diablo boolean, poe boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.inquiry_staff where user_id=auth.uid()) then raise exception 'staff required' using errcode='42501'; end if;
 return query select p.customer,bool_or(p.state='diablo'),bool_or(p.state='poe') from public.inquiry_presence p
 where p.seen >= now()-interval '65 seconds' and p.state<>'away' group by p.customer;
end; $$;
revoke all on function public.report_inquiry_presence(uuid,bigint,text),public.read_inquiry_presence() from public,anon;
grant execute on function public.report_inquiry_presence(uuid,bigint,text),public.read_inquiry_presence() to authenticated;
commit;
