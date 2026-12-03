-- =====================================================================
-- DEVİR — acil / servis hasta devir-teslim ve takip
-- Supabase projesi: "devir" (datijtuthverlinpmcoc, eu-central-1 Frankfurt)
-- Lunosfer veritabanından (hhtoezrhvipiketlelqh) TAMAMEN AYRI.
--
-- Erişim modeli
--   * Supabase Auth kullanılmıyor. Servise kodla katılan her cihaz rastgele
--     bir "üye anahtarı" (64 hex) alır; veritabanında yalnızca SHA-256
--     özeti durur.
--   * İstemci tablolara DOĞRUDAN erişemez: RLS açık, politika yok, tablo
--     yetkileri geri alındı. Her okuma/yazma, anahtarı ilk parametre olarak
--     alan public.devir_* RPC'lerinden geçer (security definer + açık üyelik
--     kontrolü).
--   * Yardımcılar API'ye açık olmayan devir_private şemasında.
--   * Canlı güncelleme: realtime.send ile "devir:<realtime_key>" konusuna
--     yalnızca {p: hasta_id} sinyali gider; hasta verisi kanaldan geçmez.
--
-- Veri azaltma (KVKK)
--   * Ad-soyad / TC / protokol no alanı YOK: baş harf + yaş + cinsiyet.
--   * Çıkışı verilen kayıtlar servisin saklama süresi dolunca (varsayılan
--     7 gün) kalıcı silinir; 30 gündür dokunulmamış aktif kayıtlar da.
--   * IP adresleri yalnızca tuzlu özet olarak, hız sınırı için 2 gün tutulur.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists devir_private; -- anon/authenticated bu şemaya USAGE yetkisine sahip değil

create table if not exists devir_private.config (k text primary key, v text not null);
insert into devir_private.config (k, v)
values ('ip_salt', encode(extensions.gen_random_bytes(16), 'hex'))
on conflict (k) do nothing;

-- ---------------------------------------------------------------------
-- Tablolar
-- ---------------------------------------------------------------------
create table public.workspaces (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (char_length(name) between 1 and 80),
  invite_code      text not null unique,
  admin_code       text not null unique,
  realtime_key     text not null default encode(extensions.gen_random_bytes(16), 'hex'),
  retention_hours  int  not null default 168 check (retention_hours between 12 and 720),
  settings         jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now(),
  last_activity_at timestamptz not null default now()
);

create table public.members (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  token_hash   bytea not null unique,
  display_name text not null check (char_length(display_name) between 1 and 40),
  title        text check (title is null or char_length(title) <= 30),
  role         text not null default 'member' check (role in ('admin', 'member')),
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index members_workspace_idx on public.members (workspace_id);

create table public.areas (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 40),
  color        text not null default 'gray'
               check (color in ('yellow', 'red', 'green', 'blue', 'purple', 'orange', 'pink', 'gray')),
  sort_order   int not null default 0,
  created_at   timestamptz not null default now()
);
create index areas_workspace_idx on public.areas (workspace_id);

create table public.beds (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  area_id      uuid not null references public.areas(id) on delete cascade,
  label        text not null check (char_length(label) between 1 and 20),
  sort_order   int not null default 0,
  archived_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index beds_workspace_idx on public.beds (workspace_id);
create index beds_area_idx on public.beds (area_id);
create unique index beds_unique_label on public.beds (area_id, label) where archived_at is null;

create table public.patients (
  id                    uuid primary key default gen_random_uuid(),
  workspace_id          uuid not null references public.workspaces(id) on delete cascade,
  bed_id                uuid references public.beds(id) on delete set null,
  status                text not null default 'active' check (status in ('active', 'discharged')),
  initials              text not null check (char_length(initials) between 1 and 8),
  age                   int  check (age between 0 and 130),
  sex                   text check (sex in ('E', 'K')),
  severity              text not null default 'stable' check (severity in ('stable', 'watch', 'critical')),
  flags                 text[] not null default '{}',
  complaint             text not null default '' check (char_length(complaint) <= 300),
  history               text not null default '' check (char_length(history) <= 8000),
  comorbidities         text[] not null default '{}',
  pmh_note              text not null default '' check (char_length(pmh_note) <= 4000),
  medications           text not null default '' check (char_length(medications) <= 4000),
  allergies             text not null default '' check (char_length(allergies) <= 500),
  exam                  text not null default '' check (char_length(exam) <= 8000),
  assessment            text not null default '' check (char_length(assessment) <= 2000),
  done_text             text not null default '' check (char_length(done_text) <= 8000),
  plan                  text not null default '' check (char_length(plan) <= 4000),
  watch_for             text not null default '' check (char_length(watch_for) <= 2000),
  disposition           text not null default 'pending'
                        check (disposition in ('pending', 'discharge', 'admit', 'icu', 'transfer', 'observe')),
  disposition_note      text not null default '' check (char_length(disposition_note) <= 500),
  responsible_member_id uuid references public.members(id) on delete set null,
  bed_label             text,   -- son yatak (geçmiş görünümü için anlık kopya)
  area_name             text,
  area_color            text,
  arrived_at            timestamptz not null default now(),
  discharged_at         timestamptz,
  outcome               text check (outcome in ('discharge', 'admit', 'icu', 'transfer', 'ex', 'ama', 'left', 'other')),
  outcome_note          text not null default '' check (char_length(outcome_note) <= 500),
  created_by            uuid references public.members(id) on delete set null,
  created_by_name       text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  updated_by_name       text,
  constraint patients_bed_only_active check (status = 'active' or bed_id is null)
);
create unique index patients_one_per_bed on public.patients (bed_id) where status = 'active' and bed_id is not null;
create index patients_ws_status_idx on public.patients (workspace_id, status);
create index patients_discharged_idx on public.patients (discharged_at) where status = 'discharged';

create table public.items (
  id                 uuid primary key default gen_random_uuid(),
  workspace_id       uuid not null references public.workspaces(id) on delete cascade,
  patient_id         uuid not null references public.patients(id) on delete cascade,
  kind               text not null check (kind in ('test', 'consult', 'task')),
  title              text not null check (char_length(title) between 1 and 120),
  status             text not null default 'pending' check (status in ('pending', 'done', 'cancelled')),
  result             text not null default '' check (char_length(result) <= 2000),
  flagged            boolean not null default false,
  due_at             timestamptz,
  assignee_member_id uuid references public.members(id) on delete set null,
  created_by_name    text,
  created_at         timestamptz not null default now(),
  done_at            timestamptz,
  done_by_name       text,
  updated_at         timestamptz not null default now()
);
create index items_patient_idx on public.items (patient_id);
create index items_ws_status_idx on public.items (workspace_id, status);

create table public.vitals (
  id              uuid primary key default gen_random_uuid(),
  workspace_id    uuid not null references public.workspaces(id) on delete cascade,
  patient_id      uuid not null references public.patients(id) on delete cascade,
  taken_at        timestamptz not null default now(),
  sbp             int check (sbp between 0 and 350),
  dbp             int check (dbp between 0 and 250),
  hr              int check (hr between 0 and 300),
  rr              int check (rr between 0 and 80),
  spo2            int check (spo2 between 0 and 100),
  temp            numeric(4,1) check (temp between 25 and 45),
  glucose         int check (glucose between 0 and 3000),
  gcs             int check (gcs between 3 and 15),
  pain            int check (pain between 0 and 10),
  note            text not null default '' check (char_length(note) <= 300),
  created_by_name text,
  created_at      timestamptz not null default now()
);
create index vitals_patient_idx on public.vitals (patient_id, taken_at desc);

create table public.notes (
  id               uuid primary key default gen_random_uuid(),
  workspace_id     uuid not null references public.workspaces(id) on delete cascade,
  patient_id       uuid not null references public.patients(id) on delete cascade,
  body             text not null check (char_length(body) between 1 and 4000),
  author_member_id uuid references public.members(id) on delete set null,
  author_name      text,
  created_at       timestamptz not null default now()
);
create index notes_patient_idx on public.notes (patient_id, created_at desc);

create table public.bed_stays (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  bed_id       uuid not null references public.beds(id) on delete cascade,
  patient_id   uuid not null references public.patients(id) on delete cascade,
  started_at   timestamptz not null default now(),
  ended_at     timestamptz,
  end_reason   text check (end_reason in ('move', 'discharge', 'unbed'))
);
create index bed_stays_bed_idx on public.bed_stays (bed_id, started_at desc);
create index bed_stays_patient_idx on public.bed_stays (patient_id);

create table public.events (
  id              bigint generated always as identity primary key,
  workspace_id    uuid not null references public.workspaces(id) on delete cascade,
  patient_id      uuid references public.patients(id) on delete cascade,
  actor_member_id uuid references public.members(id) on delete set null,
  actor_name      text,
  type            text not null,
  data            jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);
create index events_ws_idx on public.events (workspace_id, id desc);
create index events_patient_idx on public.events (patient_id, id desc);

-- Öğrenme notları: hastaya bağlı DEĞİL, saklama süresiyle silinmez.
create table public.pearls (
  id               uuid primary key default gen_random_uuid(),
  workspace_id     uuid not null references public.workspaces(id) on delete cascade,
  body             text not null check (char_length(body) between 1 and 2000),
  context          text not null default '' check (char_length(context) <= 120),
  author_member_id uuid references public.members(id) on delete set null,
  author_name      text,
  created_at       timestamptz not null default now()
);
create index pearls_ws_idx on public.pearls (workspace_id, created_at desc);

create table public.join_attempts (
  id         bigint generated always as identity primary key,
  ip_hash    text not null,
  ok         boolean not null,
  kind       text not null default 'join',
  created_at timestamptz not null default now()
);
create index join_attempts_ip_idx on public.join_attempts (ip_hash, created_at desc);

-- Tablolar API'ye kapalı: RLS açık + hiç politika yok => anon/authenticated satır göremez/yazamaz.
alter table public.workspaces enable row level security;
alter table public.members enable row level security;
alter table public.areas enable row level security;
alter table public.beds enable row level security;
alter table public.patients enable row level security;
alter table public.items enable row level security;
alter table public.vitals enable row level security;
alter table public.notes enable row level security;
alter table public.bed_stays enable row level security;
alter table public.events enable row level security;
alter table public.pearls enable row level security;
alter table public.join_attempts enable row level security;

-- ---------------------------------------------------------------------
-- Yardımcılar (devir_private — API'ye açık değil)
-- ---------------------------------------------------------------------
create or replace function devir_private.client_ip_hash()
returns text language plpgsql volatile set search_path = '' as $$
declare h json; ip text; salt text;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    h := null;
  end;
  ip := coalesce(
    nullif(btrim(split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1)), ''),
    nullif(h ->> 'cf-connecting-ip', ''),
    nullif(h ->> 'x-real-ip', ''),
    'bilinmiyor');
  select v into salt from devir_private.config where k = 'ip_salt';
  return encode(extensions.digest(ip || '|' || coalesce(salt, ''), 'sha256'), 'hex');
end $$;

-- Karışmayan harf/rakamlar (0/O, 1/I/L yok): 31 karakter.
create or replace function devir_private.gen_code(n int)
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  b bytea := extensions.gen_random_bytes(n);
  r text := '';
begin
  for i in 0 .. n - 1 loop
    r := r || substr(alphabet, (get_byte(b, i) % 31) + 1, 1);
  end loop;
  return r;
end $$;

create or replace function devir_private.unique_code(n int)
returns text language plpgsql volatile set search_path = '' as $$
declare c text;
begin
  loop
    c := devir_private.gen_code(n);
    exit when not exists (select 1 from public.workspaces where invite_code = c or admin_code = c);
  end loop;
  return c;
end $$;

create or replace function devir_private.norm_code(p text)
returns text language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

create or replace function devir_private.text_array(j jsonb, max_n int, max_len int)
returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(left(btrim(s.v), max_len) order by s.o) filter (where btrim(s.v) <> ''), '{}'::text[])
  from (
    select t.v, t.o
    from jsonb_array_elements_text(case when jsonb_typeof(j) = 'array' then j else '[]'::jsonb end)
         with ordinality as t(v, o)
    order by t.o
    limit max_n
  ) s;
$$;

-- Anahtardan üyeyi bulur; yoksa 28000 (istemci bunu "oturum düştü" sayar).
create or replace function devir_private.auth(p_token text, p_admin boolean default false)
returns public.members language plpgsql volatile set search_path = '' as $$
declare m public.members;
begin
  if p_token is null or char_length(p_token) < 32 then
    raise exception 'Oturum bulunamadı. Servise yeniden katılın.' using errcode = '28000', hint = 'devir_auth';
  end if;
  select * into m from public.members where token_hash = extensions.digest(p_token, 'sha256');
  if not found then
    raise exception 'Bu cihazın servis üyeliği bulunamadı (çıkarılmış olabilirsiniz). Kodla yeniden katılın.'
      using errcode = '28000', hint = 'devir_auth';
  end if;
  if p_admin and m.role <> 'admin' then
    raise exception 'Bu işlem için yönetici yetkisi gerekir.' using errcode = '42501';
  end if;
  if m.last_seen_at < now() - interval '1 minute' then
    update public.members set last_seen_at = now() where id = m.id;
  end if;
  return m;
end $$;

create or replace function devir_private.log(p_m public.members, p_patient uuid, p_type text, p_data jsonb default '{}'::jsonb)
returns void language sql volatile set search_path = '' as $$
  insert into public.events (workspace_id, patient_id, actor_member_id, actor_name, type, data)
  values (p_m.workspace_id, p_patient, p_m.id, p_m.display_name, p_type, coalesce(p_data, '{}'::jsonb));
$$;

-- Aynı kişinin aynı hastadaki art arda alan güncellemelerini tek olayda birleştirir
-- (otomatik kayıt her duraksamada yazdığı için zaman çizelgesi boğulmasın).
create or replace function devir_private.log_update(p_m public.members, p_patient uuid, p_fields text[])
returns void language plpgsql volatile set search_path = '' as $$
declare e public.events;
begin
  select * into e from public.events
   where patient_id = p_patient
   order by id desc limit 1;
  if found and e.type = 'update' and e.actor_member_id = p_m.id and e.created_at > now() - interval '15 minutes' then
    update public.events
       set data = jsonb_build_object('fields', to_jsonb(array(
             select distinct f from unnest(
               array(select jsonb_array_elements_text(coalesce(e.data -> 'fields', '[]'::jsonb))) || p_fields) f))),
           created_at = now()
     where id = e.id;
  else
    perform devir_private.log(p_m, p_patient, 'update', jsonb_build_object('fields', to_jsonb(p_fields)));
  end if;
end $$;

create or replace function devir_private.notify(p_ws uuid, p_patient uuid default null)
returns void language plpgsql volatile set search_path = '' as $$
declare k text;
begin
  update public.workspaces set last_activity_at = now() where id = p_ws returning realtime_key into k;
  if k is null then return; end if;
  begin
    perform realtime.send(jsonb_build_object('p', p_patient), 'change', 'devir:' || k, false);
  exception when others then
    null; -- canlı kanal yoksa sessiz geç; istemci periyodik yenilemeyle telafi eder
  end;
end $$;

create or replace function devir_private.touch_patient(p_id uuid, p_m public.members)
returns void language sql volatile set search_path = '' as $$
  update public.patients set updated_at = now(), updated_by_name = p_m.display_name where id = p_id;
$$;

-- Beyaz listedeki hasta alanlarını uygular (sorumlu hariç).
create or replace function devir_private.apply_patch(p_id uuid, p jsonb, p_m public.members)
returns public.patients language plpgsql volatile set search_path = '' as $$
declare r public.patients;
begin
  if p ? 'initials' and btrim(coalesce(p ->> 'initials', '')) = '' then
    raise exception 'Baş harfler boş olamaz.' using errcode = '22023';
  end if;
  update public.patients x set
    initials         = case when p ? 'initials' then left(btrim(p ->> 'initials'), 8) else x.initials end,
    age              = case when p ? 'age' then nullif(p ->> 'age', '')::int else x.age end,
    sex              = case when p ? 'sex' then nullif(p ->> 'sex', '') else x.sex end,
    severity         = case when p ? 'severity' then coalesce(nullif(p ->> 'severity', ''), 'stable') else x.severity end,
    flags            = case when p ? 'flags' then devir_private.text_array(p -> 'flags', 20, 40) else x.flags end,
    complaint        = case when p ? 'complaint' then left(coalesce(p ->> 'complaint', ''), 300) else x.complaint end,
    history          = case when p ? 'history' then left(coalesce(p ->> 'history', ''), 8000) else x.history end,
    comorbidities    = case when p ? 'comorbidities' then devir_private.text_array(p -> 'comorbidities', 40, 60) else x.comorbidities end,
    pmh_note         = case when p ? 'pmh_note' then left(coalesce(p ->> 'pmh_note', ''), 4000) else x.pmh_note end,
    medications      = case when p ? 'medications' then left(coalesce(p ->> 'medications', ''), 4000) else x.medications end,
    allergies        = case when p ? 'allergies' then left(coalesce(p ->> 'allergies', ''), 500) else x.allergies end,
    exam             = case when p ? 'exam' then left(coalesce(p ->> 'exam', ''), 8000) else x.exam end,
    assessment       = case when p ? 'assessment' then left(coalesce(p ->> 'assessment', ''), 2000) else x.assessment end,
    done_text        = case when p ? 'done_text' then left(coalesce(p ->> 'done_text', ''), 8000) else x.done_text end,
    plan             = case when p ? 'plan' then left(coalesce(p ->> 'plan', ''), 4000) else x.plan end,
    watch_for        = case when p ? 'watch_for' then left(coalesce(p ->> 'watch_for', ''), 2000) else x.watch_for end,
    disposition      = case when p ? 'disposition' then coalesce(nullif(p ->> 'disposition', ''), 'pending') else x.disposition end,
    disposition_note = case when p ? 'disposition_note' then left(coalesce(p ->> 'disposition_note', ''), 500) else x.disposition_note end,
    arrived_at       = case when p ? 'arrived_at' then coalesce(nullif(p ->> 'arrived_at', '')::timestamptz, x.arrived_at) else x.arrived_at end,
    updated_at       = now(),
    updated_by_name  = p_m.display_name
  where x.id = p_id
  returning * into r;
  return r;
exception
  when check_violation then
    raise exception 'Girilen değerlerden biri geçerli aralığın dışında.' using errcode = '22023';
  when invalid_text_representation or datetime_field_overflow or invalid_datetime_format then
    raise exception 'Girilen değerlerden biri okunamadı.' using errcode = '22023';
end $$;

create or replace function devir_private.member_in_ws(p_member uuid, p_ws uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.members where id = p_member and workspace_id = p_ws);
$$;


-- ---------------------------------------------------------------------
-- Herkese açık uçlar (anahtarsız)
-- ---------------------------------------------------------------------
create or replace function public.devir_create_workspace(
  p_name text, p_display_name text, p_title text default null, p_areas jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ip text := devir_private.client_ip_hash();
  w public.workspaces; m public.members; tok text;
  a jsonb; v_area uuid; n_beds int; pref text; ord int := 0; total int := 0;
begin
  if (select count(*) from public.join_attempts
       where ip_hash = ip and kind = 'create' and created_at > now() - interval '1 day') >= 15 then
    raise exception 'Bu ağdan bugün çok fazla servis oluşturuldu. Yarın tekrar deneyin.';
  end if;
  p_name := btrim(coalesce(p_name, ''));
  p_display_name := btrim(coalesce(p_display_name, ''));
  if p_name = '' then raise exception 'Servis adı gerekli.' using errcode = '22023'; end if;
  if p_display_name = '' then raise exception 'Adınız gerekli.' using errcode = '22023'; end if;
  if p_areas is null then
    p_areas := '[{"name":"Sarı Alan","color":"yellow","beds":12,"prefix":"S"},
                 {"name":"Kırmızı Alan","color":"red","beds":12,"prefix":"K"}]'::jsonb;
  end if;
  if jsonb_typeof(p_areas) <> 'array' or jsonb_array_length(p_areas) > 20 then
    raise exception 'En fazla 20 alan oluşturulabilir.' using errcode = '22023';
  end if;

  insert into public.join_attempts (ip_hash, ok, kind) values (ip, true, 'create');
  insert into public.workspaces (name, invite_code, admin_code)
  values (left(p_name, 80), devir_private.unique_code(8), devir_private.unique_code(10))
  returning * into w;

  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.members (workspace_id, token_hash, display_name, title, role)
  values (w.id, extensions.digest(tok, 'sha256'), left(p_display_name, 40),
          nullif(left(btrim(coalesce(p_title, '')), 30), ''), 'admin')
  returning * into m;

  for a in select value from jsonb_array_elements(p_areas) loop
    if btrim(coalesce(a ->> 'name', '')) = '' then continue; end if;
    insert into public.areas (workspace_id, name, color, sort_order)
    values (w.id, left(btrim(a ->> 'name'), 40),
            case when a ->> 'color' in ('yellow','red','green','blue','purple','orange','pink','gray') then a ->> 'color' else 'gray' end,
            ord)
    returning id into v_area;
    ord := ord + 1;
    n_beds := least(greatest(coalesce(nullif(a ->> 'beds', '')::int, 0), 0), 80);
    total := total + n_beds;
    if total > 300 then raise exception 'Toplam yatak sayısı 300''ü geçemez.' using errcode = '22023'; end if;
    pref := left(btrim(coalesce(a ->> 'prefix', '')), 10);
    insert into public.beds (workspace_id, area_id, label, sort_order)
    select w.id, v_area, pref || i::text, i from generate_series(1, n_beds) as i;
  end loop;

  perform devir_private.log(m, null, 'workspace_create', jsonb_build_object('name', w.name));
  return jsonb_build_object(
    'workspace_id', w.id, 'token', tok, 'member_id', m.id, 'name', w.name,
    'display_name', m.display_name, 'role', m.role,
    'invite_code', w.invite_code, 'admin_code', w.admin_code);
end $$;

-- Kod yanlışsa HATA FIRLATMAZ ({ok:false} döner) ki başarısız deneme kaydı
-- geri alınmasın ve hız sınırı çalışsın.
create or replace function public.devir_join(p_code text, p_display_name text, p_title text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ip text := devir_private.client_ip_hash();
  c text := devir_private.norm_code(p_code);
  w public.workspaces; is_admin boolean := false; tok text; m public.members;
begin
  if (select count(*) from public.join_attempts
       where ip_hash = ip and kind = 'join' and not ok and created_at > now() - interval '1 hour') >= 20 then
    return jsonb_build_object('ok', false, 'error', 'Çok fazla hatalı deneme. Bir saat sonra tekrar deneyin.');
  end if;
  p_display_name := btrim(coalesce(p_display_name, ''));
  if p_display_name = '' then
    return jsonb_build_object('ok', false, 'error', 'Adınızı yazın.');
  end if;
  if char_length(c) >= 6 then
    select * into w from public.workspaces where invite_code = c;
    if not found then
      select * into w from public.workspaces where admin_code = c;
      is_admin := found;
    end if;
  end if;
  if w.id is null then
    insert into public.join_attempts (ip_hash, ok, kind) values (ip, false, 'join');
    return jsonb_build_object('ok', false, 'error', 'Bu kodla bir servis bulunamadı. Kodu kontrol edin.');
  end if;
  if (select count(*) from public.members where workspace_id = w.id) >= 300 then
    return jsonb_build_object('ok', false, 'error', 'Bu servis üye sınırına ulaştı.');
  end if;
  insert into public.join_attempts (ip_hash, ok, kind) values (ip, true, 'join');
  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.members (workspace_id, token_hash, display_name, title, role)
  values (w.id, extensions.digest(tok, 'sha256'), left(p_display_name, 40),
          nullif(left(btrim(coalesce(p_title, '')), 30), ''),
          case when is_admin then 'admin' else 'member' end)
  returning * into m;
  perform devir_private.log(m, null, 'member_join', jsonb_build_object('name', m.display_name, 'role', m.role));
  perform devir_private.notify(w.id, null);
  return jsonb_build_object('ok', true, 'workspace_id', w.id, 'token', tok, 'member_id', m.id,
                            'name', w.name, 'display_name', m.display_name, 'role', m.role);
end $$;

create or replace function public.devir_my_workspaces(p_tokens text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if p_tokens is null or cardinality(p_tokens) = 0 then return '[]'::jsonb; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'token', t.tok, 'workspace_id', w.id, 'name', w.name, 'role', m.role,
             'display_name', m.display_name, 'title', m.title,
             'active_count', (select count(*) from public.patients p where p.workspace_id = w.id and p.status = 'active'),
             'bed_count', (select count(*) from public.beds b where b.workspace_id = w.id and b.archived_at is null))
             order by w.last_activity_at desc), '[]'::jsonb)
    from (select distinct x as tok from unnest(p_tokens[1:20]) x where char_length(x) >= 32) t
    join public.members m on m.token_hash = extensions.digest(t.tok, 'sha256')
    join public.workspaces w on w.id = m.workspace_id);
end $$;

-- ---------------------------------------------------------------------
-- Okuma
-- ---------------------------------------------------------------------
create or replace function public.devir_board(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; w public.workspaces;
begin
  m := devir_private.auth(p_token);
  select * into w from public.workspaces where id = m.workspace_id;
  return jsonb_build_object(
    'workspace', jsonb_build_object(
      'id', w.id, 'name', w.name, 'invite_code', w.invite_code, 'retention_hours', w.retention_hours,
      'realtime_key', w.realtime_key, 'settings', w.settings, 'created_at', w.created_at),
    'me', jsonb_build_object('id', m.id, 'display_name', m.display_name, 'title', m.title, 'role', m.role),
    'members', (select coalesce(jsonb_agg(jsonb_build_object(
                  'id', x.id, 'display_name', x.display_name, 'title', x.title, 'role', x.role,
                  'last_seen_at', x.last_seen_at) order by x.display_name), '[]'::jsonb)
                from public.members x where x.workspace_id = w.id),
    'areas', (select coalesce(jsonb_agg(to_jsonb(a) order by a.sort_order, a.created_at), '[]'::jsonb)
              from public.areas a where a.workspace_id = w.id),
    'beds', (select coalesce(jsonb_agg(to_jsonb(b) order by b.sort_order, b.created_at), '[]'::jsonb)
             from public.beds b where b.workspace_id = w.id and b.archived_at is null),
    'patients', (select coalesce(jsonb_agg(to_jsonb(p) order by p.arrived_at), '[]'::jsonb)
                 from public.patients p where p.workspace_id = w.id and p.status = 'active'),
    'items', (select coalesce(jsonb_agg(to_jsonb(i) order by i.created_at), '[]'::jsonb)
              from public.items i join public.patients p on p.id = i.patient_id
              where i.workspace_id = w.id and p.status = 'active'),
    'last_vitals', (select coalesce(jsonb_agg(s.v), '[]'::jsonb) from (
                      select distinct on (v.patient_id) to_jsonb(v) as v
                      from public.vitals v join public.patients p on p.id = v.patient_id
                      where v.workspace_id = w.id and p.status = 'active'
                      order by v.patient_id, v.taken_at desc) s),
    'server_time', now());
end $$;

create or replace function public.devir_patient(p_token text, p_patient_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; p public.patients;
begin
  m := devir_private.auth(p_token);
  select * into p from public.patients where id = p_patient_id and workspace_id = m.workspace_id;
  if not found then
    raise exception 'Hasta kaydı bulunamadı (silinmiş olabilir).' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'patient', to_jsonb(p),
    'items', (select coalesce(jsonb_agg(to_jsonb(i) order by i.created_at), '[]'::jsonb)
              from public.items i where i.patient_id = p.id),
    'vitals', (select coalesce(jsonb_agg(to_jsonb(v) order by v.taken_at desc), '[]'::jsonb)
               from public.vitals v where v.patient_id = p.id),
    'notes', (select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at desc), '[]'::jsonb)
              from public.notes n where n.patient_id = p.id),
    'events', (select coalesce(jsonb_agg(to_jsonb(e) order by e.id desc), '[]'::jsonb)
               from (select * from public.events where patient_id = p.id order by id desc limit 300) e),
    'stays', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', s.id, 'bed_id', s.bed_id, 'bed_label', b.label, 'area_name', a.name, 'area_color', a.color,
                'started_at', s.started_at, 'ended_at', s.ended_at, 'end_reason', s.end_reason)
                order by s.started_at), '[]'::jsonb)
              from public.bed_stays s join public.beds b on b.id = s.bed_id join public.areas a on a.id = b.area_id
              where s.patient_id = p.id),
    'server_time', now());
end $$;

create or replace function public.devir_history(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members;
begin
  m := devir_private.auth(p_token);
  return jsonb_build_object(
    'discharged', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'initials', p.initials, 'age', p.age, 'sex', p.sex, 'severity', p.severity,
        'complaint', p.complaint, 'assessment', p.assessment, 'bed_label', p.bed_label,
        'area_name', p.area_name, 'area_color', p.area_color, 'arrived_at', p.arrived_at,
        'created_at', p.created_at, 'discharged_at', p.discharged_at, 'outcome', p.outcome,
        'outcome_note', p.outcome_note) order by p.discharged_at desc), '[]'::jsonb)
      from public.patients p where p.workspace_id = m.workspace_id and p.status = 'discharged'),
    'retention_hours', (select retention_hours from public.workspaces where id = m.workspace_id),
    'server_time', now());
end $$;

create or replace function public.devir_bed_history(p_token text, p_bed_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members;
begin
  m := devir_private.auth(p_token);
  if not exists (select 1 from public.beds where id = p_bed_id and workspace_id = m.workspace_id) then
    raise exception 'Yatak bulunamadı.' using errcode = 'P0002';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'started_at', s.started_at, 'ended_at', s.ended_at, 'end_reason', s.end_reason,
             'patient_id', p.id, 'initials', p.initials, 'age', p.age, 'sex', p.sex,
             'complaint', p.complaint, 'status', p.status, 'outcome', p.outcome, 'severity', p.severity)
             order by s.started_at desc), '[]'::jsonb)
    from (select * from public.bed_stays where bed_id = p_bed_id order by started_at desc limit 100) s
    join public.patients p on p.id = s.patient_id);
end $$;

create or replace function public.devir_activity(p_token text, p_limit int default 100)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members;
begin
  m := devir_private.auth(p_token);
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', e.id, 'type', e.type, 'data', e.data, 'actor_name', e.actor_name, 'created_at', e.created_at,
             'patient_id', e.patient_id, 'initials', p.initials, 'bed_label', p.bed_label, 'patient_status', p.status)
             order by e.id desc), '[]'::jsonb)
    from (select * from public.events where workspace_id = m.workspace_id
          order by id desc limit least(greatest(coalesce(p_limit, 100), 1), 300)) e
    left join public.patients p on p.id = e.patient_id);
end $$;

-- ---------------------------------------------------------------------
-- Hasta yazma
-- ---------------------------------------------------------------------
create or replace function public.devir_admit(p_token text, p_bed_id uuid, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m public.members; pid uuid; r public.patients;
  v_label text; v_area text; v_color text;
begin
  m := devir_private.auth(p_token);
  if btrim(coalesce(p_data ->> 'initials', '')) = '' then
    raise exception 'Baş harfler gerekli.' using errcode = '22023';
  end if;
  if (select count(*) from public.patients where workspace_id = m.workspace_id and status = 'active') >= 300 then
    raise exception 'Aktif hasta sınırına ulaşıldı (300).';
  end if;
  if p_bed_id is not null then
    select bd.label, a.name, a.color into v_label, v_area, v_color
      from public.beds bd join public.areas a on a.id = bd.area_id
     where bd.id = p_bed_id and bd.workspace_id = m.workspace_id and bd.archived_at is null;
    if not found then raise exception 'Yatak bulunamadı.' using errcode = 'P0002'; end if;
  end if;
  begin
    insert into public.patients (workspace_id, bed_id, initials, responsible_member_id, created_by,
                                 created_by_name, updated_by_name, bed_label, area_name, area_color)
    values (m.workspace_id, p_bed_id, left(btrim(p_data ->> 'initials'), 8),
            case when coalesce((p_data ->> 'assign_me')::boolean, true) then m.id end,
            m.id, m.display_name, m.display_name, v_label, v_area, v_color)
    returning id into pid;
  exception when unique_violation then
    raise exception 'Bu yatak az önce doldu. Başka bir yatak seçin.' using errcode = '23505';
  end;
  r := devir_private.apply_patch(pid, p_data - 'initials' - 'assign_me' - 'responsible_member_id', m);
  if p_bed_id is not null then
    insert into public.bed_stays (workspace_id, bed_id, patient_id) values (m.workspace_id, p_bed_id, pid);
  end if;
  perform devir_private.log(m, pid, 'admit', jsonb_build_object('bed', v_label, 'area', v_area));
  perform devir_private.notify(m.workspace_id, pid);
  return to_jsonb(r);
end $$;

-- p_base: düzenlemeye başlarken görülen değerler. Biri arada aynı alanı
-- değiştirdiyse yazmaz, {ok:false, conflicts:[...]} döner.
create or replace function public.devir_update_patient(p_token text, p_patient_id uuid, p_patch jsonb, p_base jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m public.members; p public.patients; r public.patients; cur jsonb; k text;
  conflicts jsonb := '[]'::jsonb; changed text[] := '{}'::text[]; rest text[];
  allowed constant text[] := array['initials','age','sex','severity','flags','complaint','history','comorbidities',
    'pmh_note','medications','allergies','exam','assessment','done_text','plan','watch_for','disposition',
    'disposition_note','arrived_at','responsible_member_id'];
  new_resp uuid; from_name text; to_name text;
begin
  m := devir_private.auth(p_token);
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Geçersiz istek.' using errcode = '22023';
  end if;
  select * into p from public.patients where id = p_patient_id and workspace_id = m.workspace_id for update;
  if not found then raise exception 'Hasta kaydı bulunamadı (silinmiş olabilir).' using errcode = 'P0002'; end if;
  cur := to_jsonb(p);

  if p_base is not null and jsonb_typeof(p_base) = 'object' then
    for k in select jsonb_object_keys(p_base) loop
      if p_patch ? k and (cur -> k) is distinct from (p_base -> k) and (cur -> k) is distinct from (p_patch -> k) then
        conflicts := conflicts || jsonb_build_array(jsonb_build_object('field', k, 'current', cur -> k));
      end if;
    end loop;
    if jsonb_array_length(conflicts) > 0 then
      return jsonb_build_object('ok', false, 'conflicts', conflicts, 'patient', cur);
    end if;
  end if;

  for k in select jsonb_object_keys(p_patch) loop
    if not (k = any (allowed)) then raise exception 'Bilinmeyen alan: %', k using errcode = '22023'; end if;
    if (cur -> k) is distinct from (p_patch -> k) then changed := changed || k; end if;
  end loop;
  if cardinality(changed) = 0 then
    return jsonb_build_object('ok', true, 'patient', cur);
  end if;

  if 'responsible_member_id' = any (changed) then
    new_resp := nullif(p_patch ->> 'responsible_member_id', '')::uuid;
    if new_resp is not null and not devir_private.member_in_ws(new_resp, m.workspace_id) then
      raise exception 'Seçilen kişi bu serviste değil.' using errcode = '22023';
    end if;
    select display_name into from_name from public.members where id = p.responsible_member_id;
    select display_name into to_name from public.members where id = new_resp;
    update public.patients set responsible_member_id = new_resp where id = p.id;
    perform devir_private.log(m, p.id, 'assign', jsonb_build_object('from', from_name, 'to', to_name));
  end if;

  r := devir_private.apply_patch(p.id, p_patch - 'responsible_member_id', m);

  if 'severity' = any (changed) then
    perform devir_private.log(m, p.id, 'severity', jsonb_build_object('from', p.severity, 'to', r.severity));
  end if;
  if 'disposition' = any (changed) then
    perform devir_private.log(m, p.id, 'disposition', jsonb_build_object('from', p.disposition, 'to', r.disposition));
  end if;
  rest := array(select f from unnest(changed) f where f not in ('severity', 'disposition', 'responsible_member_id'));
  if cardinality(rest) > 0 then
    perform devir_private.log_update(m, p.id, rest);
  end if;
  perform devir_private.notify(m.workspace_id, p.id);
  select to_jsonb(x) into cur from public.patients x where x.id = p.id;
  return jsonb_build_object('ok', true, 'patient', cur);
end $$;

-- Taşı. Hedef yatak doluysa iki hasta yer değiştirir. p_bed_id null = yatak bekleyenlere al.
create or replace function public.devir_move(p_token text, p_patient_id uuid, p_bed_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m public.members; p public.patients; q public.patients; has_q boolean := false; old_bed uuid;
  t_label text; t_area text; t_color text; o_label text; o_area text; o_color text;
begin
  m := devir_private.auth(p_token);
  select * into p from public.patients
   where id = p_patient_id and workspace_id = m.workspace_id and status = 'active' for update;
  if not found then raise exception 'Aktif hasta bulunamadı.' using errcode = 'P0002'; end if;
  if p.bed_id is not distinct from p_bed_id then return jsonb_build_object('ok', true, 'swapped', false); end if;
  old_bed := p.bed_id; o_label := p.bed_label; o_area := p.area_name; o_color := p.area_color;

  if p_bed_id is not null then
    select bd.label, a.name, a.color into t_label, t_area, t_color
      from public.beds bd join public.areas a on a.id = bd.area_id
     where bd.id = p_bed_id and bd.workspace_id = m.workspace_id and bd.archived_at is null;
    if not found then raise exception 'Yatak bulunamadı.' using errcode = 'P0002'; end if;
    select * into q from public.patients where bed_id = p_bed_id and status = 'active' for update;
    has_q := found;
  end if;

  update public.bed_stays set ended_at = now(), end_reason = case when p_bed_id is null then 'unbed' else 'move' end
   where patient_id = p.id and ended_at is null;
  if has_q then
    update public.bed_stays set ended_at = now(), end_reason = 'move' where patient_id = q.id and ended_at is null;
    update public.patients set bed_id = null where id = q.id;
  end if;

  update public.patients
     set bed_id = p_bed_id,
         bed_label = coalesce(t_label, bed_label), area_name = coalesce(t_area, area_name), area_color = coalesce(t_color, area_color),
         updated_at = now(), updated_by_name = m.display_name
   where id = p.id;
  if p_bed_id is not null then
    insert into public.bed_stays (workspace_id, bed_id, patient_id) values (m.workspace_id, p_bed_id, p.id);
  end if;

  if has_q then
    update public.patients
       set bed_id = old_bed,
           bed_label = case when old_bed is null then bed_label else o_label end,
           area_name = case when old_bed is null then area_name else o_area end,
           area_color = case when old_bed is null then area_color else o_color end,
           updated_at = now(), updated_by_name = m.display_name
     where id = q.id;
    if old_bed is not null then
      insert into public.bed_stays (workspace_id, bed_id, patient_id) values (m.workspace_id, old_bed, q.id);
    end if;
    perform devir_private.log(m, q.id, 'move', jsonb_build_object(
      'from', t_label, 'to', case when old_bed is null then null else o_label end, 'swap', true));
  end if;
  perform devir_private.log(m, p.id, 'move', jsonb_build_object(
    'from', case when old_bed is null then null else o_label end, 'to', t_label, 'swap', has_q));
  perform devir_private.notify(m.workspace_id, p.id);
  return jsonb_build_object('ok', true, 'swapped', has_q);
end $$;

create or replace function public.devir_discharge(p_token text, p_patient_id uuid, p_outcome text, p_note text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; p public.patients;
begin
  m := devir_private.auth(p_token);
  if p_outcome is null or p_outcome not in ('discharge','admit','icu','transfer','ex','ama','left','other') then
    raise exception 'Geçersiz çıkış türü.' using errcode = '22023';
  end if;
  select * into p from public.patients
   where id = p_patient_id and workspace_id = m.workspace_id and status = 'active' for update;
  if not found then raise exception 'Aktif hasta bulunamadı.' using errcode = 'P0002'; end if;
  update public.bed_stays set ended_at = now(), end_reason = 'discharge' where patient_id = p.id and ended_at is null;
  update public.patients
     set status = 'discharged', bed_id = null, discharged_at = now(), outcome = p_outcome,
         outcome_note = left(coalesce(p_note, ''), 500), updated_at = now(), updated_by_name = m.display_name
   where id = p.id;
  perform devir_private.log(m, p.id, 'discharge', jsonb_build_object(
    'outcome', p_outcome, 'note', left(coalesce(p_note, ''), 500), 'bed', p.bed_label));
  perform devir_private.notify(m.workspace_id, p.id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.devir_reopen(p_token text, p_patient_id uuid, p_bed_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; p public.patients; v_label text; v_area text; v_color text;
begin
  m := devir_private.auth(p_token);
  select * into p from public.patients
   where id = p_patient_id and workspace_id = m.workspace_id and status = 'discharged' for update;
  if not found then raise exception 'Çıkışı verilmiş kayıt bulunamadı.' using errcode = 'P0002'; end if;
  if p_bed_id is not null then
    select bd.label, a.name, a.color into v_label, v_area, v_color
      from public.beds bd join public.areas a on a.id = bd.area_id
     where bd.id = p_bed_id and bd.workspace_id = m.workspace_id and bd.archived_at is null;
    if not found then raise exception 'Yatak bulunamadı.' using errcode = 'P0002'; end if;
    if exists (select 1 from public.patients where bed_id = p_bed_id and status = 'active') then
      raise exception 'Seçilen yatak dolu.' using errcode = '23505';
    end if;
  end if;
  update public.patients
     set status = 'active', discharged_at = null, outcome = null, outcome_note = '', bed_id = p_bed_id,
         bed_label = coalesce(v_label, bed_label), area_name = coalesce(v_area, area_name),
         area_color = coalesce(v_color, area_color), updated_at = now(), updated_by_name = m.display_name
   where id = p.id;
  if p_bed_id is not null then
    insert into public.bed_stays (workspace_id, bed_id, patient_id) values (m.workspace_id, p_bed_id, p.id);
  end if;
  perform devir_private.log(m, p.id, 'reopen', jsonb_build_object('bed', v_label));
  perform devir_private.notify(m.workspace_id, p.id);
  return jsonb_build_object('ok', true);
end $$;


-- Toplu devret / devral. p_member_id null = sorumluyu kaldır.
create or replace function public.devir_assign(p_token text, p_patient_ids uuid[], p_member_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; p public.patients; from_name text; to_name text; n int := 0;
begin
  m := devir_private.auth(p_token);
  if p_member_id is not null and not devir_private.member_in_ws(p_member_id, m.workspace_id) then
    raise exception 'Seçilen kişi bu serviste değil.' using errcode = '22023';
  end if;
  select display_name into to_name from public.members where id = p_member_id;
  for p in select * from public.patients
            where id = any (coalesce(p_patient_ids, '{}'::uuid[])) and workspace_id = m.workspace_id
              and status = 'active' and responsible_member_id is distinct from p_member_id
            for update loop
    select display_name into from_name from public.members where id = p.responsible_member_id;
    update public.patients set responsible_member_id = p_member_id, updated_at = now(), updated_by_name = m.display_name
     where id = p.id;
    perform devir_private.log(m, p.id, 'assign', jsonb_build_object('from', from_name, 'to', to_name));
    n := n + 1;
  end loop;
  if n > 0 then perform devir_private.notify(m.workspace_id, null); end if;
  return jsonb_build_object('ok', true, 'count', n);
end $$;

-- ---------------------------------------------------------------------
-- Tetkik / konsültasyon / görev
-- ---------------------------------------------------------------------
create or replace function public.devir_add_items(
  p_token text, p_patient_id uuid, p_kind text, p_titles text[],
  p_due_at timestamptz default null, p_assignee uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; titles text[]; res jsonb;
begin
  m := devir_private.auth(p_token);
  if p_kind is null or p_kind not in ('test', 'consult', 'task') then
    raise exception 'Geçersiz tür.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.patients where id = p_patient_id and workspace_id = m.workspace_id) then
    raise exception 'Hasta kaydı bulunamadı.' using errcode = 'P0002';
  end if;
  titles := array(select s.x from (
                    select left(btrim(u.t), 120) as x, min(u.o) as o
                    from unnest(coalesce(p_titles, '{}'::text[])) with ordinality as u(t, o)
                    where btrim(u.t) <> '' group by 1) s
                  order by s.o limit 30);
  if cardinality(titles) = 0 then raise exception 'En az bir başlık gerekli.' using errcode = '22023'; end if;
  if (select count(*) from public.items where patient_id = p_patient_id) + cardinality(titles) > 200 then
    raise exception 'Bu hasta için kayıt sınırı aşıldı.';
  end if;
  if p_assignee is not null and not devir_private.member_in_ws(p_assignee, m.workspace_id) then
    raise exception 'Seçilen kişi bu serviste değil.' using errcode = '22023';
  end if;
  with ins as (
    insert into public.items (workspace_id, patient_id, kind, title, due_at, assignee_member_id, created_by_name)
    select m.workspace_id, p_patient_id, p_kind, t, p_due_at, p_assignee, m.display_name from unnest(titles) t
    returning *)
  select coalesce(jsonb_agg(to_jsonb(ins)), '[]'::jsonb) into res from ins;
  perform devir_private.touch_patient(p_patient_id, m);
  perform devir_private.log(m, p_patient_id, 'item_add', jsonb_build_object('kind', p_kind, 'titles', to_jsonb(titles)));
  perform devir_private.notify(m.workspace_id, p_patient_id);
  return res;
end $$;

create or replace function public.devir_update_item(p_token text, p_item_id uuid, p_patch jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; it public.items; r public.items; new_status text;
begin
  m := devir_private.auth(p_token);
  select * into it from public.items where id = p_item_id and workspace_id = m.workspace_id for update;
  if not found then raise exception 'Kayıt bulunamadı (silinmiş olabilir).' using errcode = 'P0002'; end if;
  new_status := coalesce(nullif(p_patch ->> 'status', ''), it.status);
  if new_status not in ('pending', 'done', 'cancelled') then raise exception 'Geçersiz durum.' using errcode = '22023'; end if;
  if p_patch ? 'assignee_member_id' and nullif(p_patch ->> 'assignee_member_id', '') is not null
     and not devir_private.member_in_ws((p_patch ->> 'assignee_member_id')::uuid, m.workspace_id) then
    raise exception 'Seçilen kişi bu serviste değil.' using errcode = '22023';
  end if;
  update public.items set
    title = case when p_patch ? 'title' and btrim(coalesce(p_patch ->> 'title', '')) <> '' then left(btrim(p_patch ->> 'title'), 120) else title end,
    status = new_status,
    result = case when p_patch ? 'result' then left(coalesce(p_patch ->> 'result', ''), 2000) else result end,
    flagged = case when p_patch ? 'flagged' then coalesce((p_patch ->> 'flagged')::boolean, false) else flagged end,
    due_at = case when p_patch ? 'due_at' then nullif(p_patch ->> 'due_at', '')::timestamptz else due_at end,
    assignee_member_id = case when p_patch ? 'assignee_member_id' then nullif(p_patch ->> 'assignee_member_id', '')::uuid else assignee_member_id end,
    done_at = case when new_status = 'done' and it.status <> 'done' then now() when new_status <> 'done' then null else done_at end,
    done_by_name = case when new_status = 'done' and it.status <> 'done' then m.display_name when new_status <> 'done' then null else done_by_name end,
    updated_at = now()
  where id = it.id
  returning * into r;
  if new_status <> it.status then
    perform devir_private.log(m, it.patient_id,
      case new_status when 'done' then 'item_done' when 'cancelled' then 'item_cancel' else 'item_reopen' end,
      jsonb_build_object('kind', it.kind, 'title', r.title, 'result', r.result, 'flagged', r.flagged));
  end if;
  perform devir_private.touch_patient(it.patient_id, m);
  perform devir_private.notify(m.workspace_id, it.patient_id);
  return to_jsonb(r);
end $$;


-- ---------------------------------------------------------------------
-- Vitaller ve notlar
-- ---------------------------------------------------------------------
create or replace function public.devir_add_vitals(p_token text, p_patient_id uuid, p_v jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; v public.vitals;
begin
  m := devir_private.auth(p_token);
  if not exists (select 1 from public.patients where id = p_patient_id and workspace_id = m.workspace_id) then
    raise exception 'Hasta kaydı bulunamadı.' using errcode = 'P0002';
  end if;
  begin
    insert into public.vitals (workspace_id, patient_id, taken_at, sbp, dbp, hr, rr, spo2, temp, glucose, gcs, pain, note, created_by_name)
    values (m.workspace_id, p_patient_id,
            coalesce(nullif(p_v ->> 'taken_at', '')::timestamptz, now()),
            nullif(p_v ->> 'sbp', '')::int, nullif(p_v ->> 'dbp', '')::int, nullif(p_v ->> 'hr', '')::int,
            nullif(p_v ->> 'rr', '')::int, nullif(p_v ->> 'spo2', '')::int, nullif(p_v ->> 'temp', '')::numeric,
            nullif(p_v ->> 'glucose', '')::int, nullif(p_v ->> 'gcs', '')::int, nullif(p_v ->> 'pain', '')::int,
            left(coalesce(p_v ->> 'note', ''), 300), m.display_name)
    returning * into v;
  exception
    when check_violation then
      raise exception 'Değerlerden biri geçerli aralığın dışında.' using errcode = '22023';
    when invalid_text_representation or numeric_value_out_of_range then
      raise exception 'Değerlerden biri sayı değil.' using errcode = '22023';
  end;
  if num_nonnulls(v.sbp, v.dbp, v.hr, v.rr, v.spo2, v.temp, v.glucose, v.gcs, v.pain) = 0 and v.note = '' then
    raise exception 'En az bir değer girin.' using errcode = '22023';
  end if;
  perform devir_private.touch_patient(p_patient_id, m);
  perform devir_private.log(m, p_patient_id, 'vitals', jsonb_build_object(
    'sbp', v.sbp, 'dbp', v.dbp, 'hr', v.hr, 'rr', v.rr, 'spo2', v.spo2, 'temp', v.temp,
    'glucose', v.glucose, 'gcs', v.gcs, 'pain', v.pain));
  perform devir_private.notify(m.workspace_id, p_patient_id);
  return to_jsonb(v);
end $$;


create or replace function public.devir_add_note(p_token text, p_patient_id uuid, p_body text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; n public.notes;
begin
  m := devir_private.auth(p_token);
  if btrim(coalesce(p_body, '')) = '' then raise exception 'Not boş olamaz.' using errcode = '22023'; end if;
  if not exists (select 1 from public.patients where id = p_patient_id and workspace_id = m.workspace_id) then
    raise exception 'Hasta kaydı bulunamadı.' using errcode = 'P0002';
  end if;
  insert into public.notes (workspace_id, patient_id, body, author_member_id, author_name)
  values (m.workspace_id, p_patient_id, left(btrim(p_body), 4000), m.id, m.display_name)
  returning * into n;
  perform devir_private.touch_patient(p_patient_id, m);
  perform devir_private.notify(m.workspace_id, p_patient_id);
  return to_jsonb(n);
end $$;


-- ---------------------------------------------------------------------
-- Öğrenme notları
-- ---------------------------------------------------------------------
create or replace function public.devir_pearls(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members;
begin
  m := devir_private.auth(p_token);
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'id', x.id, 'body', x.body, 'context', x.context, 'author_name', x.author_name,
            'author_member_id', x.author_member_id, 'created_at', x.created_at) order by x.created_at desc), '[]'::jsonb)
          from (select * from public.pearls where workspace_id = m.workspace_id order by created_at desc limit 500) x);
end $$;

create or replace function public.devir_add_pearl(p_token text, p_body text, p_context text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; x public.pearls;
begin
  m := devir_private.auth(p_token);
  if btrim(coalesce(p_body, '')) = '' then raise exception 'Not boş olamaz.' using errcode = '22023'; end if;
  insert into public.pearls (workspace_id, body, context, author_member_id, author_name)
  values (m.workspace_id, left(btrim(p_body), 2000), left(btrim(coalesce(p_context, '')), 120), m.id, m.display_name)
  returning * into x;
  perform devir_private.notify(m.workspace_id, null);
  return to_jsonb(x);
end $$;


-- ---------------------------------------------------------------------
-- Kişisel
-- ---------------------------------------------------------------------
create or replace function public.devir_update_me(p_token text, p_display_name text, p_title text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; r public.members;
begin
  m := devir_private.auth(p_token);
  if btrim(coalesce(p_display_name, '')) = '' then raise exception 'Ad boş olamaz.' using errcode = '22023'; end if;
  update public.members set display_name = left(btrim(p_display_name), 40),
         title = nullif(left(btrim(coalesce(p_title, '')), 30), '')
   where id = m.id returning * into r;
  perform devir_private.notify(m.workspace_id, null);
  return jsonb_build_object('id', r.id, 'display_name', r.display_name, 'title', r.title, 'role', r.role);
end $$;


-- ---------------------------------------------------------------------
-- Yönetici
-- ---------------------------------------------------------------------
create or replace function public.devir_admin(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; w public.workspaces;
begin
  m := devir_private.auth(p_token, true);
  select * into w from public.workspaces where id = m.workspace_id;
  return jsonb_build_object(
    'invite_code', w.invite_code, 'admin_code', w.admin_code, 'retention_hours', w.retention_hours,
    'members', (select coalesce(jsonb_agg(jsonb_build_object(
                  'id', x.id, 'display_name', x.display_name, 'title', x.title, 'role', x.role,
                  'created_at', x.created_at, 'last_seen_at', x.last_seen_at)
                  order by (x.role = 'admin') desc, x.display_name), '[]'::jsonb)
                from public.members x where x.workspace_id = w.id));
end $$;

create or replace function public.devir_update_workspace(p_token text, p_patch jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; w public.workspaces;
begin
  m := devir_private.auth(p_token, true);
  if p_patch ? 'name' and btrim(coalesce(p_patch ->> 'name', '')) = '' then
    raise exception 'Servis adı boş olamaz.' using errcode = '22023';
  end if;
  begin
    update public.workspaces set
      name = case when p_patch ? 'name' then left(btrim(p_patch ->> 'name'), 80) else name end,
      retention_hours = case when p_patch ? 'retention_hours' then (p_patch ->> 'retention_hours')::int else retention_hours end,
      settings = case when p_patch ? 'settings' and jsonb_typeof(p_patch -> 'settings') = 'object'
                      then settings || (p_patch -> 'settings') else settings end
    where id = m.workspace_id returning * into w;
  exception when check_violation then
    raise exception 'Saklama süresi 12 saat ile 30 gün arasında olmalı.' using errcode = '22023';
  end;
  perform devir_private.log(m, null, 'settings', p_patch - 'settings');
  perform devir_private.notify(m.workspace_id, null);
  return jsonb_build_object('ok', true, 'name', w.name, 'retention_hours', w.retention_hours, 'settings', w.settings);
end $$;

create or replace function public.devir_save_area(p_token text, p_area jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; a public.areas; aid uuid := nullif(p_area ->> 'id', '')::uuid;
begin
  m := devir_private.auth(p_token, true);
  if aid is null and btrim(coalesce(p_area ->> 'name', '')) = '' then
    raise exception 'Alan adı gerekli.' using errcode = '22023';
  end if;
  begin
    if aid is not null then
      update public.areas set
        name = coalesce(nullif(left(btrim(coalesce(p_area ->> 'name', '')), 40), ''), name),
        color = coalesce(nullif(p_area ->> 'color', ''), color)
      where id = aid and workspace_id = m.workspace_id returning * into a;
      if not found then raise exception 'Alan bulunamadı.' using errcode = 'P0002'; end if;
      update public.patients p set area_name = a.name, area_color = a.color
        from public.beds b where p.bed_id = b.id and b.area_id = a.id and p.status = 'active';
    else
      if (select count(*) from public.areas where workspace_id = m.workspace_id) >= 20 then
        raise exception 'En fazla 20 alan olabilir.';
      end if;
      insert into public.areas (workspace_id, name, color, sort_order)
      values (m.workspace_id, left(btrim(p_area ->> 'name'), 40), coalesce(nullif(p_area ->> 'color', ''), 'gray'),
              coalesce((select max(sort_order) + 1 from public.areas where workspace_id = m.workspace_id), 0))
      returning * into a;
    end if;
  exception when check_violation then
    raise exception 'Geçersiz alan rengi veya adı.' using errcode = '22023';
  end;
  perform devir_private.log(m, null, 'area_save', jsonb_build_object('name', a.name, 'new', aid is null));
  perform devir_private.notify(m.workspace_id, null);
  return to_jsonb(a);
end $$;


create or replace function public.devir_add_beds(p_token text, p_area_id uuid, p_labels text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; labels text[]; n int;
begin
  m := devir_private.auth(p_token, true);
  if not exists (select 1 from public.areas where id = p_area_id and workspace_id = m.workspace_id) then
    raise exception 'Alan bulunamadı.' using errcode = 'P0002';
  end if;
  labels := array(select left(btrim(l), 20) from unnest(coalesce(p_labels, '{}'::text[])) l where btrim(l) <> '');
  n := cardinality(labels);
  if n = 0 then raise exception 'Yatak adı gerekli.' using errcode = '22023'; end if;
  if (select count(*) from public.beds where workspace_id = m.workspace_id and archived_at is null) + n > 300 then
    raise exception 'Toplam yatak sayısı 300''ü geçemez.';
  end if;
  begin
    insert into public.beds (workspace_id, area_id, label, sort_order)
    select m.workspace_id, p_area_id, l,
           coalesce((select max(sort_order) from public.beds where area_id = p_area_id and archived_at is null), 0) + o::int
    from unnest(labels) with ordinality as u(l, o);
  exception when unique_violation then
    raise exception 'Bu alanda aynı adlı bir yatak zaten var.' using errcode = '23505';
  end;
  perform devir_private.log(m, null, 'bed_add', jsonb_build_object('count', n));
  perform devir_private.notify(m.workspace_id, null);
  return jsonb_build_object('ok', true, 'count', n);
end $$;

create or replace function public.devir_save_bed(p_token text, p_bed jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; b public.beds; bid uuid := nullif(p_bed ->> 'id', '')::uuid; new_area uuid := nullif(p_bed ->> 'area_id', '')::uuid;
begin
  m := devir_private.auth(p_token, true);
  if new_area is not null and not exists (select 1 from public.areas where id = new_area and workspace_id = m.workspace_id) then
    raise exception 'Alan bulunamadı.' using errcode = 'P0002';
  end if;
  begin
    update public.beds set
      label = coalesce(nullif(left(btrim(coalesce(p_bed ->> 'label', '')), 20), ''), label),
      area_id = coalesce(new_area, area_id),
      sort_order = case when new_area is not null and new_area <> area_id
                        then coalesce((select max(sort_order) + 1 from public.beds where area_id = new_area), 0)
                        else sort_order end
    where id = bid and workspace_id = m.workspace_id and archived_at is null
    returning * into b;
  exception when unique_violation then
    raise exception 'Bu alanda aynı adlı bir yatak zaten var.' using errcode = '23505';
  end;
  if b.id is null then raise exception 'Yatak bulunamadı.' using errcode = 'P0002'; end if;
  update public.patients p set bed_label = b.label, area_name = a.name, area_color = a.color
    from public.areas a where a.id = b.area_id and p.bed_id = b.id and p.status = 'active';
  perform devir_private.notify(m.workspace_id, null);
  return to_jsonb(b);
end $$;

create or replace function public.devir_delete_bed(p_token text, p_bed_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; b public.beds;
begin
  m := devir_private.auth(p_token, true);
  select * into b from public.beds where id = p_bed_id and workspace_id = m.workspace_id and archived_at is null;
  if not found then raise exception 'Yatak bulunamadı.' using errcode = 'P0002'; end if;
  if exists (select 1 from public.patients where bed_id = b.id and status = 'active') then
    raise exception 'Yatak dolu. Önce hastayı taşıyın ya da çıkış verin.';
  end if;
  update public.beds set archived_at = now() where id = b.id;
  perform devir_private.log(m, null, 'bed_delete', jsonb_build_object('label', b.label));
  perform devir_private.notify(m.workspace_id, null);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.devir_reorder(p_token text, p_kind text, p_ids uuid[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members;
begin
  m := devir_private.auth(p_token, true);
  if p_kind = 'areas' then
    update public.areas a set sort_order = u.o::int
      from unnest(coalesce(p_ids, '{}'::uuid[])) with ordinality as u(id, o)
     where a.id = u.id and a.workspace_id = m.workspace_id;
  elsif p_kind = 'beds' then
    update public.beds b set sort_order = u.o::int
      from unnest(coalesce(p_ids, '{}'::uuid[])) with ordinality as u(id, o)
     where b.id = u.id and b.workspace_id = m.workspace_id;
  else
    raise exception 'Geçersiz tür.' using errcode = '22023';
  end if;
  perform devir_private.notify(m.workspace_id, null);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.devir_rotate_code(p_token text, p_which text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; c text;
begin
  m := devir_private.auth(p_token, true);
  if p_which = 'invite' then
    c := devir_private.unique_code(8);
    update public.workspaces set invite_code = c where id = m.workspace_id;
  elsif p_which = 'admin' then
    c := devir_private.unique_code(10);
    update public.workspaces set admin_code = c where id = m.workspace_id;
  else
    raise exception 'Geçersiz kod türü.' using errcode = '22023';
  end if;
  perform devir_private.log(m, null, 'code_rotate', jsonb_build_object('which', p_which));
  perform devir_private.notify(m.workspace_id, null);
  return jsonb_build_object('ok', true, 'code', c);
end $$;

create or replace function public.devir_set_member(p_token text, p_member_id uuid, p_patch jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; x public.members; new_role text;
begin
  m := devir_private.auth(p_token, true);
  select * into x from public.members where id = p_member_id and workspace_id = m.workspace_id for update;
  if not found then raise exception 'Üye bulunamadı.' using errcode = 'P0002'; end if;
  new_role := coalesce(nullif(p_patch ->> 'role', ''), x.role);
  if new_role not in ('admin', 'member') then raise exception 'Geçersiz rol.' using errcode = '22023'; end if;
  if x.role = 'admin' and new_role = 'member' and not exists (
       select 1 from public.members where workspace_id = m.workspace_id and role = 'admin' and id <> x.id) then
    raise exception 'Serviste en az bir yönetici kalmalı.';
  end if;
  if p_patch ? 'display_name' and btrim(coalesce(p_patch ->> 'display_name', '')) = '' then
    raise exception 'Ad boş olamaz.' using errcode = '22023';
  end if;
  update public.members set
    role = new_role,
    display_name = case when p_patch ? 'display_name' then left(btrim(p_patch ->> 'display_name'), 40) else display_name end,
    title = case when p_patch ? 'title' then nullif(left(btrim(coalesce(p_patch ->> 'title', '')), 30), '') else title end
  where id = x.id returning * into x;
  perform devir_private.log(m, null, 'member_update', jsonb_build_object('name', x.display_name, 'role', x.role));
  perform devir_private.notify(m.workspace_id, null);
  return jsonb_build_object('ok', true);
end $$;




notify pgrst, 'reload schema';
