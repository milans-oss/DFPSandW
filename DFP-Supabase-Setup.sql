-- DFP 5.0 | Run once in the Supabase SQL Editor.
-- Safe to rerun; does not erase existing DFP records or change unrelated tables.
begin;
create schema if not exists dfp5_private;
revoke all on schema dfp5_private from public, anon, authenticated, service_role;
create table if not exists dfp5_private.documents (
  scope text primary key check (scope in ('shared','private','ai')),
  revision text not null
);
create table if not exists dfp5_private.records (
  scope text not null references dfp5_private.documents(scope) on delete cascade,
  record_key text not null,
  record_value text not null,
  primary key (scope, record_key)
);
alter table dfp5_private.documents enable row level security;
alter table dfp5_private.records enable row level security;
revoke all on all tables in schema dfp5_private from public, anon, authenticated, service_role;

-- Only the DFP Vercel server may call these functions. A publishable/anon key cannot.
create or replace function public.dfp5_status()
returns boolean language sql stable security definer set search_path = ''
as $$ select count(*) = 3 from dfp5_private.documents $$;

create or replace function public.dfp5_read(p_scope text, p_known text default null)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select case when p_known is not null and d.revision = p_known
    then jsonb_build_object('revision',d.revision,'unchanged',true)
    else jsonb_build_object('revision',d.revision,'records',
      coalesce((select jsonb_object_agg(r.record_key,r.record_value)
        from dfp5_private.records r where r.scope=d.scope),'{}'::jsonb))
  end
  from dfp5_private.documents d where d.scope=p_scope
$$;

-- Entire migration commits together (private data and AI limits included).
-- Refuses to replace an already-initialized database.
create or replace function public.dfp5_initialize(p_documents jsonb)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare entry record;
begin
  perform pg_advisory_xact_lock(572136901245::bigint);
  if exists(select 1 from dfp5_private.documents) then return false; end if;
  if jsonb_typeof(p_documents) is distinct from 'object'
      or not (p_documents ?& array['shared','private','ai'])
      or (select count(*) from jsonb_object_keys(p_documents)) <> 3 then
    raise exception 'Expected all three DFP scopes';
  end if;
  for entry in select key,value from jsonb_each(p_documents) loop
    insert into dfp5_private.documents(scope,revision)
      values (entry.key,entry.value->>'revision');
    insert into dfp5_private.records(scope,record_key,record_value)
      select entry.key, k.key, k.value
      from jsonb_each_text(entry.value->'records') k;
  end loop;
  return true;
end $$;

-- Atomic compare-and-swap. Writes only altered rows, never a stale snapshot.
create or replace function public.dfp5_write(
  p_scope text, p_expected text, p_next text, p_upserts jsonb, p_deletes text[]
)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare current_revision text;
begin
  select revision into current_revision from dfp5_private.documents
    where scope=p_scope for update;
  if current_revision is null or current_revision is distinct from p_expected
    then return false; end if;
  delete from dfp5_private.records
    where scope=p_scope and record_key=any(p_deletes);
  insert into dfp5_private.records(scope,record_key,record_value)
    select p_scope,k.key,k.value from jsonb_each_text(p_upserts) k
    on conflict(scope,record_key) do update set record_value=excluded.record_value;
  update dfp5_private.documents set revision=p_next where scope=p_scope;
  return true;
end $$;

revoke all on function public.dfp5_status() from public, anon, authenticated;
revoke all on function public.dfp5_read(text,text) from public, anon, authenticated;
revoke all on function public.dfp5_initialize(jsonb) from public, anon, authenticated;
revoke all on function public.dfp5_write(text,text,text,jsonb,text[]) from public, anon, authenticated;
grant execute on function public.dfp5_status() to service_role;
grant execute on function public.dfp5_read(text,text) to service_role;
grant execute on function public.dfp5_initialize(jsonb) to service_role;
grant execute on function public.dfp5_write(text,text,text,jsonb,text[]) to service_role;
notify pgrst, 'reload schema';
commit;
select 'DFP database ready. Migration is performed from Combined in DFP.' as result;
