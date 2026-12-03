-- Yerel test iskeleti: Supabase rollerini, extensions şemasını ve realtime.send
-- fonksiyonunu taklit eder. Sıra: bu dosya → ../001_devir.sql → ../002_devir_silme.sql
-- (pg_cron satırları hariç) → test_rpc.sql. Beklenen çıktı: "TUM TESTLER GECTI".
-- Supabase ortamını taklit eden yerel test iskeleti
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists realtime;
create table if not exists realtime.sent (id bigserial primary key, payload jsonb, event text, topic text, private boolean, at timestamptz default now());
create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true)
returns void language plpgsql as $$ begin insert into realtime.sent(payload, event, topic, private) values (payload, event, topic, private); end $$;
grant usage on schema public to anon, authenticated;
