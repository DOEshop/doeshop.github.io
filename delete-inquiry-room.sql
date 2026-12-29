begin;
create or replace function public.delete_inquiry_room(room_game text, room_customer uuid, last_seen bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.inquiry_staff where user_id = auth.uid()) then
    raise exception 'staff_required' using errcode = '42501';
  end if;
  if exists (select 1 from public.inquiry_messages
             where game = room_game and customer = room_customer and id > last_seen) then
    raise exception 'room_changed';
  end if;
  delete from public.inquiry_messages
  where game = room_game and customer = room_customer and id <= last_seen;
end;
$$;
revoke all on function public.delete_inquiry_room(text,uuid,bigint) from public, anon, authenticated;
grant execute on function public.delete_inquiry_room(text,uuid,bigint) to authenticated;
commit;
