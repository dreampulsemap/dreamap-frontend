-- 023: Kullanıcı e-postalarını herkese açık API'den gizle.
--
-- Sorun (28 Kasım 2026 gece kontrolü): user_profiles ve profiles tablolarının
-- SELECT politikası herkese açık (true / is_guest=false) ve anon +
-- authenticated rolleri tablo düzeyinde SELECT yetkisine sahipti. Sitede
-- gömülü anon anahtarıyla `GET /rest/v1/user_profiles?select=*` tüm kayıtlı
-- kullanıcıların e-postasını döndürüyordu; dağıtık bir tarayıcı bunu
-- 28 Kasım 17:07 UTC'de yaptı.
--
-- Çözüm: bu iki tabloda anon/authenticated için tablo düzeyindeki SELECT
-- yetkisini kaldırıp `email` hariç tüm sütunlara sütun düzeyinde SELECT ver.
-- E-postayı auth.users tetikleyicileri (handle_new_user,
-- sync_user_profile_email) yazmaya devam ediyor; sunucu (service_role)
-- etkilenmiyor.
--
-- DİKKAT: Bu tablolara ileride sütun eklenirse anon/authenticated o sütunu
-- otomatik okuyamaz; ekleyen migration'a `grant select (yeni_sutun) on
-- public.user_profiles to anon, authenticated;` eklenmeli.
--
-- Önkoşul: web istemcisi select('*') / e-posta upsert'ünü bırakmış olmalı
-- (lib/supabase.js, bu PR). Eski Android sürümleri profil ekranında
-- getPublicProfile API'sine düşer (ProfileRepository yedeği).

do $$
declare
  t text;
  cols text;
begin
  foreach t in array array['user_profiles', 'profiles'] loop
    select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
      into cols
      from information_schema.columns
     where table_schema = 'public' and table_name = t and column_name <> 'email';

    execute format('revoke select on public.%I from anon, authenticated', t);
    execute format('grant select (%s) on public.%I to anon, authenticated', cols, t);
  end loop;
end $$;
