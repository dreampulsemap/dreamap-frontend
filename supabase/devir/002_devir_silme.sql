-- =====================================================================
-- DEVİR — 2. parça: SİLME içeren uçlar + saklama süresi temizliği
-- 001_devir.sql'den sonra uygulanır. Supabase MCP aracı gövdesinde DELETE
-- geçen fonksiyonlar için kullanıcı onayı istediğinden ayrı dosyada.
--   * devir_private.cleanup(): saklama süresi dolan çıkışlı kayıtlar,
--     30 gündür dokunulmamış aktif kayıtlar, 45 gündür görünmeyen üyeler,
--     2 günden eski giriş denemeleri kalıcı silinir (pg_cron, saatte bir).
--   * Kayıt/iş/vital/not/öğrenme notu silme, servisten ayrılma, üye çıkarma,
--     alan ve servis silme.
-- =====================================================================

-- Saklama süresi temizliği (pg_cron saatte bir çağırır).
create or replace function devir_private.cleanup()
returns jsonb language plpgsql volatile set search_path = '' as $$
declare n_dis int; n_stale int; n_ev int; n_mem int; n_att int;
begin
  delete from public.patients p using public.workspaces w
   where p.workspace_id = w.id and p.status = 'discharged'
     and p.discharged_at < now() - make_interval(hours => w.retention_hours);
  get diagnostics n_dis = row_count;

  delete from public.patients where status = 'active' and updated_at < now() - interval '30 days';
  get diagnostics n_stale = row_count;

  delete from public.events where patient_id is null and created_at < now() - interval '30 days';
  get diagnostics n_ev = row_count;

  delete from public.members where role = 'member' and last_seen_at < now() - interval '45 days';
  get diagnostics n_mem = row_count;

  delete from public.join_attempts where created_at < now() - interval '2 days';
  get diagnostics n_att = row_count;

  return jsonb_build_object('discharged', n_dis, 'stale_active', n_stale, 'events', n_ev, 'members', n_mem, 'attempts', n_att);
end $$;

create or replace function public.devir_delete_patient(p_token text, p_patient_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; p public.patients;
begin
  m := devir_private.auth(p_token);
  select * into p from public.patients where id = p_patient_id and workspace_id = m.workspace_id for update;
  if not found then raise exception 'Kayıt bulunamadı.' using errcode = 'P0002'; end if;
  if m.role <> 'admin' and p.created_by is distinct from m.id then
    raise exception 'Kaydı yalnızca ekleyen kişi veya yönetici silebilir.' using errcode = '42501';
  end if;
  delete from public.patients where id = p.id;
  perform devir_private.log(m, null, 'patient_delete', jsonb_build_object('bed', p.bed_label));
  perform devir_private.notify(m.workspace_id, p.id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.devir_delete_item(p_token text, p_item_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; it public.items;
begin
  m := devir_private.auth(p_token);
  delete from public.items where id = p_item_id and workspace_id = m.workspace_id returning * into it;
  if not found then raise exception 'Kayıt bulunamadı.' using errcode = 'P0002'; end if;
  perform devir_private.log(m, it.patient_id, 'item_delete', jsonb_build_object('kind', it.kind, 'title', it.title));
  perform devir_private.touch_patient(it.patient_id, m);
  perform devir_private.notify(m.workspace_id, it.patient_id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.devir_delete_vitals(p_token text, p_vitals_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; v public.vitals;
begin
  m := devir_private.auth(p_token);
  delete from public.vitals where id = p_vitals_id and workspace_id = m.workspace_id returning * into v;
  if not found then raise exception 'Kayıt bulunamadı.' using errcode = 'P0002'; end if;
  perform devir_private.notify(m.workspace_id, v.patient_id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.devir_delete_note(p_token text, p_note_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; n public.notes;
begin
  m := devir_private.auth(p_token);
  select * into n from public.notes where id = p_note_id and workspace_id = m.workspace_id;
  if not found then raise exception 'Not bulunamadı.' using errcode = 'P0002'; end if;
  if m.role <> 'admin' and n.author_member_id is distinct from m.id then
    raise exception 'Notu yalnızca yazan kişi veya yönetici silebilir.' using errcode = '42501';
  end if;
  delete from public.notes where id = n.id;
  perform devir_private.notify(m.workspace_id, n.patient_id);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.devir_delete_pearl(p_token text, p_pearl_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; x public.pearls;
begin
  m := devir_private.auth(p_token);
  select * into x from public.pearls where id = p_pearl_id and workspace_id = m.workspace_id;
  if not found then raise exception 'Not bulunamadı.' using errcode = 'P0002'; end if;
  if m.role <> 'admin' and x.author_member_id is distinct from m.id then
    raise exception 'Notu yalnızca yazan kişi veya yönetici silebilir.' using errcode = '42501';
  end if;
  delete from public.pearls where id = x.id;
  return jsonb_build_object('ok', true);
end $$;

-- Son üye ayrılırsa servis tüm kayıtlarıyla silinir. Son yönetici ayrılırsa
-- en son görülen üye yönetici yapılır.
create or replace function public.devir_leave(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members;
begin
  m := devir_private.auth(p_token);
  if not exists (select 1 from public.members where workspace_id = m.workspace_id and id <> m.id) then
    delete from public.workspaces where id = m.workspace_id;
    return jsonb_build_object('ok', true, 'workspace_deleted', true);
  end if;
  if m.role = 'admin' and not exists (
       select 1 from public.members where workspace_id = m.workspace_id and role = 'admin' and id <> m.id) then
    update public.members set role = 'admin'
     where id = (select id from public.members where workspace_id = m.workspace_id and id <> m.id
                 order by last_seen_at desc limit 1);
  end if;
  perform devir_private.log(m, null, 'member_leave', jsonb_build_object('name', m.display_name));
  delete from public.members where id = m.id;
  perform devir_private.notify(m.workspace_id, null);
  return jsonb_build_object('ok', true, 'workspace_deleted', false);
end $$;

create or replace function public.devir_delete_area(p_token text, p_area_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; a public.areas;
begin
  m := devir_private.auth(p_token, true);
  select * into a from public.areas where id = p_area_id and workspace_id = m.workspace_id;
  if not found then raise exception 'Alan bulunamadı.' using errcode = 'P0002'; end if;
  if exists (select 1 from public.patients p join public.beds b on b.id = p.bed_id
              where b.area_id = a.id and p.status = 'active') then
    raise exception 'Bu alanda yatan hasta var. Önce taşıyın ya da çıkış verin.';
  end if;
  delete from public.areas where id = a.id;
  perform devir_private.log(m, null, 'area_delete', jsonb_build_object('name', a.name));
  perform devir_private.notify(m.workspace_id, null);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.devir_remove_member(p_token text, p_member_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; x public.members;
begin
  m := devir_private.auth(p_token, true);
  if p_member_id = m.id then raise exception 'Kendinizi çıkarmak için "Servisten ayrıl"ı kullanın.'; end if;
  select * into x from public.members where id = p_member_id and workspace_id = m.workspace_id;
  if not found then raise exception 'Üye bulunamadı.' using errcode = 'P0002'; end if;
  perform devir_private.log(m, null, 'member_remove', jsonb_build_object('name', x.display_name));
  delete from public.members where id = x.id;
  perform devir_private.notify(m.workspace_id, null);
  return jsonb_build_object('ok', true);
end $$;

-- Rotasyon değişiminde: yönetici olmayan herkesi çıkar.
create or replace function public.devir_remove_all_members(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; n int;
begin
  m := devir_private.auth(p_token, true);
  delete from public.members where workspace_id = m.workspace_id and role = 'member';
  get diagnostics n = row_count;
  perform devir_private.log(m, null, 'members_reset', jsonb_build_object('count', n));
  perform devir_private.notify(m.workspace_id, null);
  return jsonb_build_object('ok', true, 'count', n);
end $$;

create or replace function public.devir_delete_workspace(p_token text, p_confirm text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; w public.workspaces;
begin
  m := devir_private.auth(p_token, true);
  select * into w from public.workspaces where id = m.workspace_id;
  if btrim(coalesce(p_confirm, '')) <> w.name then
    raise exception 'Onay için servis adını aynen yazın.' using errcode = '22023';
  end if;
  perform devir_private.notify(w.id, null);
  delete from public.workspaces where id = w.id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- Ek kilit: RLS zaten her satırı gizliyor; tablo yetkilerini de geri al.
-- ---------------------------------------------------------------------
revoke all on table public.workspaces from anon, authenticated;
revoke all on table public.members from anon, authenticated;
revoke all on table public.areas from anon, authenticated;
revoke all on table public.beds from anon, authenticated;
revoke all on table public.patients from anon, authenticated;
revoke all on table public.items from anon, authenticated;
revoke all on table public.vitals from anon, authenticated;
revoke all on table public.notes from anon, authenticated;
revoke all on table public.bed_stays from anon, authenticated;
revoke all on table public.events from anon, authenticated;
revoke all on table public.pearls from anon, authenticated;
revoke all on table public.join_attempts from anon, authenticated;
revoke all on all functions in schema devir_private from public;

-- ---------------------------------------------------------------------
-- Zamanlanmış temizlik (Supabase pg_cron; her saat :07)
-- ---------------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('devir-temizlik', '7 * * * *', 'select devir_private.cleanup()');

notify pgrst, 'reload schema';
