begin;
create table public.order_duplicates (
  order_id bigint primary key references public.inquiry_messages(id) on delete cascade
);
alter table public.order_duplicates enable row level security;
revoke all on public.order_duplicates from public, anon, authenticated;
grant select, insert, delete on public.order_duplicates to authenticated;
create policy staff_duplicates on public.order_duplicates for all to authenticated
using (exists(select 1 from public.inquiry_staff where user_id=(select auth.uid())))
with check (exists(select 1 from public.inquiry_staff where user_id=(select auth.uid())));
commit;
