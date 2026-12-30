begin;
create table public.catalog_versions (catalog text primary key, revision bigint not null default 1);
alter table public.catalog_versions enable row level security;
revoke all on public.catalog_versions from public, anon, authenticated;
grant select on public.catalog_versions to anon, authenticated;
create policy read_versions on public.catalog_versions for select using (true);
insert into public.catalog_versions(catalog) values ('diablo_prices'),('poe_prices');
create function public.advance_catalog_version() returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.catalog_versions set revision=revision+1 where catalog=tg_table_name;
  return null;
end; $$;
revoke all on function public.advance_catalog_version() from public, anon, authenticated;
create trigger track_catalog_changes after insert or update or delete or truncate on public.diablo_prices for each statement execute function public.advance_catalog_version();
create trigger track_catalog_changes after insert or update or delete or truncate on public.poe_prices for each statement execute function public.advance_catalog_version();
alter publication supabase_realtime add table public.catalog_versions;
create function public.public_catalog_snapshot(catalog_name text, known_revision bigint default null) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare rev bigint; items jsonb;
begin
  select revision into strict rev from public.catalog_versions where catalog=catalog_name;
  if rev is distinct from known_revision then
    execute format('select coalesce(jsonb_agg(jsonb_build_object(''id'',id,''category'',category,''name'',name,''price'',price) order by sort_rank asc nulls last,created_at,id), ''[]''::jsonb) from public.%I where is_hidden=false',catalog_name) into items;
  end if;
  return jsonb_build_object('revision',rev,'rows',items);
end; $$;
revoke all on function public.public_catalog_snapshot(text,bigint) from public;
grant execute on function public.public_catalog_snapshot(text,bigint) to anon,authenticated;
commit;
