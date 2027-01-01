begin;
create or replace function public.report_shop_activity(
  visitor_key uuid, screen_name text, page_id uuid, tick bigint, view_name text
) returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform public.touch_shop_visit(visitor_key, screen_name);
  perform public.report_inquiry_presence(page_id, tick, view_name);
end;
$$;
revoke all on function public.report_shop_activity(uuid,text,uuid,bigint,text) from public,anon;
grant execute on function public.report_shop_activity(uuid,text,uuid,bigint,text) to authenticated;
notify pgrst,'reload schema';
commit;
