begin;
create table public.inquiry_answer_marks (
  message_id bigint primary key references public.inquiry_messages(id) on delete cascade,
  completed boolean not null
);
alter table public.inquiry_answer_marks enable row level security;
revoke all on public.inquiry_answer_marks from public,anon,authenticated;
grant select on public.inquiry_answer_marks to authenticated;
create policy staff_reads_marks on public.inquiry_answer_marks for select to authenticated
using (exists(select 1 from public.inquiry_staff where user_id=auth.uid()));

create view public.staff_inquiry_queue with (security_invoker=true) as
select r.game,r.customer,r.latest,r.unanswered and not coalesce(m.completed,false) as unanswered,
       coalesce(m.completed,false) as manually_completed
from public.inquiry_inbox r left join public.inquiry_answer_marks m on m.message_id=r.latest;
revoke all on public.staff_inquiry_queue from public,anon,authenticated;
grant select on public.staff_inquiry_queue to authenticated;

create function public.mark_inquiry_answer(room_game text,room_customer uuid,last_seen bigint,done boolean)
returns void language plpgsql security definer set search_path='' as $$
declare latest_msg public.inquiry_messages%rowtype;
begin
  if not exists(select 1 from public.inquiry_staff where user_id=auth.uid()) then
    raise exception 'staff_required' using errcode='42501';
  end if;
  select * into latest_msg from public.inquiry_messages where game=room_game and customer=room_customer
    order by id desc limit 1 for update;
  if not found or latest_msg.id is distinct from last_seen or latest_msg.sender<>room_customer or done is null then
    raise exception 'room_changed';
  end if;
  insert into public.inquiry_answer_marks(message_id,completed) values(last_seen,done)
  on conflict(message_id) do update set completed=excluded.completed;
end;
$$;
revoke all on function public.mark_inquiry_answer(text,uuid,bigint,boolean) from public,anon,authenticated;
grant execute on function public.mark_inquiry_answer(text,uuid,bigint,boolean) to authenticated;
alter publication supabase_realtime add table public.inquiry_answer_marks;
notify pgrst,'reload schema';
commit;
