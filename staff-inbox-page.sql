create or replace function public.staff_inbox_page(
  before_id bigint default null, game_filter text default '',
  state_filter text default '', search_term text default ''
) returns jsonb language sql stable security invoker set search_path='' as $$
  with candidates as materialized (
    select q.game,q.customer,q.latest,q.unanswered,q.manually_completed
    from public.staff_inquiry_queue q
    where exists (select 1 from public.inquiry_staff where user_id=auth.uid())
      and (before_id is null or q.latest<before_id)
      and (game_filter='' or q.game=game_filter)
      and (state_filter='' or q.unanswered=(state_filter='pending'))
      and (search_term='' or strpos(q.customer::text,lower(search_term))>0 or exists (
        select 1 from public.inquiry_messages m where m.id=q.latest and
          strpos(lower(case when m.payment_for is not null then '입금 계좌를 전송했습니다.' else m.body end),lower(search_term))>0))
    order by q.latest desc limit 101
  ), page as (select * from candidates order by latest desc limit 100)
  select jsonb_build_object('more',(select count(*)>100 from candidates),'rows',
    coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('preview',
      case when m.payment_for is not null then '입금 계좌를 전송했습니다.' else left(m.body,180) end,
      'time',m.created_at) order by p.latest desc)
      from page p join public.inquiry_messages m on m.id=p.latest),'[]'::jsonb));
$$;
revoke all on function public.staff_inbox_page(bigint,text,text,text) from public,anon;
grant execute on function public.staff_inbox_page(bigint,text,text,text) to authenticated;

create or replace function public.staff_inbox_totals()
returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('total',count(*),'pending',count(*) filter(where unanswered),
    'latest_pending',coalesce(max(latest) filter(where unanswered),0))
  from public.staff_inquiry_queue where exists(select 1 from public.inquiry_staff where user_id=auth.uid());
$$;
revoke all on function public.staff_inbox_totals() from public,anon;
grant execute on function public.staff_inbox_totals() to authenticated;
