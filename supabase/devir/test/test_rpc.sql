-- Devir RPC testleri: her çağrı PostgREST gibi "anon" rolüyle yapılır.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
select set_config('request.headers', '{"x-forwarded-for":"10.1.1.1, 172.16.0.1"}', false);

create or replace function pg_temp.call(q text) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  set local role anon;
  execute q into r;
  reset role;
  return r;
end $$;

-- hata bekleyen çağrı: SQLSTATE|mesaj döner
create or replace function pg_temp.err(q text) returns text language plpgsql as $$
declare r jsonb;
begin
  begin
    r := pg_temp.call(q);
  exception when others then
    return sqlstate || '|' || sqlerrm;
  end;
  return 'NOERROR|' || coalesce(r::text, 'null');
end $$;

do $$
declare
  ws jsonb; tok_a text; tok_b text; tok_adm2 text; tok_x text; ws_id uuid; inv text; adm text;
  board jsonb; s1 uuid; s2 uuid; k1 uuid; p1 uuid; p2 uuid; p3 uuid; r jsonb; e text; it uuid; n int;
  me_b uuid; ws2 jsonb; tok_other text; other_pid uuid; area_new uuid; bed_new uuid; v jsonb;
begin
  -- 1) servis oluştur (varsayılan Sarı 12 + Kırmızı 12)
  ws := pg_temp.call($q$select public.devir_create_workspace('SBÜ Acil İntern', 'Els', 'İntern')$q$);
  tok_a := ws->>'token'; ws_id := (ws->>'workspace_id')::uuid; inv := ws->>'invite_code'; adm := ws->>'admin_code';
  assert char_length(tok_a) = 64, 'token 64 hex olmalı';
  assert char_length(inv) = 8 and char_length(adm) = 10, 'kod uzunlukları';
  assert inv ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]+$', 'davet kodu alfabesi';
  board := pg_temp.call(format('select public.devir_board(%L)', tok_a));
  assert jsonb_array_length(board->'areas') = 2, 'iki alan';
  assert jsonb_array_length(board->'beds') = 24, '24 yatak';
  assert board->'me'->>'role' = 'admin', 'kurucu yönetici';
  assert board->'workspace' ? 'invite_code' and not (board->'workspace' ? 'admin_code'), 'pano yönetici kodunu sızdırmamalı';
  select (b->>'id')::uuid into s1 from jsonb_array_elements(board->'beds') b where b->>'label' = 'S1';
  select (b->>'id')::uuid into s2 from jsonb_array_elements(board->'beds') b where b->>'label' = 'S2';
  select (b->>'id')::uuid into k1 from jsonb_array_elements(board->'beds') b where b->>'label' = 'K1';
  assert s1 is not null and k1 is not null, 'S1/K1 var';

  -- 2) tablolara doğrudan erişim kapalı
  e := pg_temp.err('select to_jsonb(count(*)) from public.patients');
  assert e like '42501|%', 'anon tabloyu okuyamamalı: ' || e;
  e := pg_temp.err('select to_jsonb(count(*)) from public.members');
  assert e like '42501|%', 'anon members okuyamamalı: ' || e;
  e := pg_temp.err($q$select to_jsonb(devir_private.cleanup())$q$);
  assert e like '42501|%', 'anon özel şemaya erişememeli: ' || e;

  -- 3) katılma: doğru kod (küçük harf + tire ile), yanlış kod, yönetici kodu
  r := pg_temp.call(format('select public.devir_join(%L, %L, %L)', lower(substr(inv,1,4) || '-' || substr(inv,5)), 'Ayşe', 'İntern'));
  assert (r->>'ok')::boolean and r->>'role' = 'member', 'davet koduyla üye: ' || r::text;
  tok_b := r->>'token'; me_b := (r->>'member_id')::uuid;
  r := pg_temp.call(format('select public.devir_join(%L, %L)', 'ZZZZZZZZ', 'Kötü'));
  assert not (r->>'ok')::boolean, 'yanlış kod reddedilmeli';
  r := pg_temp.call(format('select public.devir_join(%L, %L)', adm, 'Asistan Dr'));
  assert r->>'role' = 'admin', 'yönetici koduyla yönetici';
  tok_adm2 := r->>'token';
  r := pg_temp.call(format('select public.devir_join(%L, %L)', inv, '   '));
  assert not (r->>'ok')::boolean, 'boş ad reddedilmeli';

  -- 4) hasta ekle
  r := pg_temp.call(format($q$select public.devir_admit(%L, %L, '{"initials":"A.Y.","age":67,"sex":"E","complaint":"Göğüs ağrısı","severity":"critical","flags":["Antikoagülan"]}')$q$, tok_a, s1));
  p1 := (r->>'id')::uuid;
  assert r->>'bed_label' = 'S1' and r->>'area_name' = 'Sarı Alan' and r->>'severity' = 'critical', 'kabul: ' || r::text;
  assert (r->>'responsible_member_id') is not null, 'ekleyen sorumlu olmalı';
  e := pg_temp.err(format($q$select public.devir_admit(%L, %L, '{"initials":"B.C."}')$q$, tok_b, s1));
  assert e like '23505|%', 'dolu yatağa ikinci hasta eklenmemeli: ' || e;
  e := pg_temp.err(format($q$select public.devir_admit(%L, %L, '{"initials":"B.C.","age":300}')$q$, tok_b, s2));
  assert e like '22023|%', 'yaş aralığı: ' || e;
  r := pg_temp.call(format($q$select public.devir_admit(%L, %L, '{"initials":"B.C.","age":45,"sex":"K","complaint":"Karın ağrısı","assign_me":false}')$q$, tok_b, s2));
  p2 := (r->>'id')::uuid;
  assert r->>'responsible_member_id' is null, 'assign_me=false sorumlu atamamalı';
  r := pg_temp.call(format($q$select public.devir_admit(%L, null, '{"initials":"D.E.","age":80,"sex":"K","complaint":"Bilinç bulanıklığı"}')$q$, tok_b));
  p3 := (r->>'id')::uuid;
  assert r->>'bed_id' is null, 'yataksız hasta';

  -- 5) alan güncelleme + çakışma
  r := pg_temp.call(format($q$select public.devir_update_patient(%L, %L, '{"plan":"Seri troponin","history":"2 saattir baskı tarzı"}')$q$, tok_a, p1));
  assert (r->>'ok')::boolean and r->'patient'->>'plan' = 'Seri troponin', 'güncelleme';
  -- B, plan'ı eski değerden ('') düzenlemeye başlamıştı → çakışma
  r := pg_temp.call(format($q$select public.devir_update_patient(%L, %L, '{"plan":"Kardiyoloji kons"}', '{"plan":""}')$q$, tok_b, p1));
  assert not (r->>'ok')::boolean and r->'conflicts'->0->>'field' = 'plan', 'çakışma algılanmalı: ' || r::text;
  -- doğru taban ile geçer
  r := pg_temp.call(format($q$select public.devir_update_patient(%L, %L, '{"plan":"Seri troponin + Kardiyoloji kons"}', '{"plan":"Seri troponin"}')$q$, tok_b, p1));
  assert (r->>'ok')::boolean, 'doğru tabanla yazılmalı';
  e := pg_temp.err(format($q$select public.devir_update_patient(%L, %L, '{"workspace_id":"x"}')$q$, tok_a, p1));
  assert e like '22023|%', 'beyaz liste dışı alan reddedilmeli: ' || e;
  r := pg_temp.call(format($q$select public.devir_update_patient(%L, %L, '{"severity":"watch","responsible_member_id":"%s"}')$q$, tok_a, p1, me_b));
  assert r->'patient'->>'responsible_member_id' = me_b::text, 'sorumlu değişimi';
  -- art arda güncellemeler tek olayda birleşmeli
  perform pg_temp.call(format($q$select public.devir_update_patient(%L, %L, '{"exam":"Ral yok"}')$q$, tok_a, p2));
  perform pg_temp.call(format($q$select public.devir_update_patient(%L, %L, '{"exam":"Ral yok, batın rahat"}')$q$, tok_a, p2));
  perform pg_temp.call(format($q$select public.devir_update_patient(%L, %L, '{"plan":"USG"}')$q$, tok_a, p2));
  select count(*) into n from public.events where patient_id = p2 and type = 'update';
  assert n = 1, 'güncelleme olayları birleşmeli, adet=' || n;

  -- 6) taşıma / yer değiştirme
  r := pg_temp.call(format('select public.devir_move(%L, %L, %L)', tok_a, p1, k1));
  assert not (r->>'swapped')::boolean, 'boş yatağa taşıma';
  r := pg_temp.call(format('select public.devir_move(%L, %L, %L)', tok_a, p2, k1));
  assert (r->>'swapped')::boolean, 'dolu yatağa taşıma yer değiştirmeli';
  assert (select bed_label from public.patients where id = p1) = 'S2', 'p1 S2''ye geçmeli';
  assert (select bed_label from public.patients where id = p2) = 'K1', 'p2 K1''e geçmeli';
  r := pg_temp.call(format('select public.devir_move(%L, %L, %L)', tok_a, p3, k1));
  assert (select bed_id from public.patients where id = p2) is null, 'yataksız hasta dolu yatağa gelince eski sakin yatak bekleyene düşmeli';
  assert (select count(*) from public.bed_stays where patient_id = p1) = 3, 'p1 üç yatak dönemi (S1, K1, S2)';
  assert (select count(*) from public.bed_stays where ended_at is null) = 2, 'açık dönem sayısı (p1 S2, p3 K1)';

  -- 7) tetkik / konsültasyon / görev
  r := pg_temp.call(format($q$select public.devir_add_items(%L, %L, 'test', array['Hemogram','Troponin','Troponin',' ','EKG'])$q$, tok_a, p1));
  assert jsonb_array_length(r) = 3, 'tekrar ve boşlar ayıklanmalı: ' || r::text;
  assert r->0->>'title' = 'Hemogram' and r->2->>'title' = 'EKG', 'sıra korunmalı';
  it := (r->1->>'id')::uuid;
  r := pg_temp.call(format($q$select public.devir_update_item(%L, %L, '{"status":"done","result":"0.02 ng/mL","flagged":false}')$q$, tok_b, it));
  assert r->>'status' = 'done' and r->>'done_by_name' = 'Ayşe' and r->>'done_at' is not null, 'sonuçlandı';
  r := pg_temp.call(format($q$select public.devir_update_item(%L, %L, '{"status":"pending"}')$q$, tok_b, it));
  assert r->>'done_at' is null, 'geri alınca done_at temizlenmeli';
  r := pg_temp.call(format($q$select public.devir_add_items(%L, %L, 'task', array['Kontrol troponin'], now() + interval '3 hours', %L)$q$, tok_a, p1, me_b));
  assert r->0->>'assignee_member_id' = me_b::text, 'görev ataması';
  e := pg_temp.err(format($q$select public.devir_add_items(%L, %L, 'zzz', array['x'])$q$, tok_a, p1));
  assert e like '22023|%', 'geçersiz tür';

  -- 8) vitaller + notlar
  v := pg_temp.call(format($q$select public.devir_add_vitals(%L, %L, '{"sbp":150,"dbp":90,"hr":"98","spo2":95,"temp":"37.4"}')$q$, tok_a, p1));
  assert (v->>'temp')::numeric = 37.4 and (v->>'hr')::int = 98, 'vital: ' || v::text;
  e := pg_temp.err(format($q$select public.devir_add_vitals(%L, %L, '{"spo2":140}')$q$, tok_a, p1));
  assert e like '22023|%', 'spo2 aralığı: ' || e;
  e := pg_temp.err(format($q$select public.devir_add_vitals(%L, %L, '{}')$q$, tok_a, p1));
  assert e like '22023|%', 'boş vital: ' || e;
  r := pg_temp.call(format($q$select public.devir_add_note(%L, %L, 'Hasta yakını bilgilendirildi')$q$, tok_b, p1));
  e := pg_temp.err(format('select public.devir_delete_note(%L, %L)', tok_a, (r->>'id')));
  assert e like 'NOERROR|%', 'yönetici başkasının notunu silebilir: ' || e;

  -- 9) toplu devral
  r := pg_temp.call(format('select public.devir_assign(%L, array[%L, %L, %L]::uuid[], %L)', tok_b, p1, p2, p3, me_b));
  assert (r->>'count')::int = 1, 'zaten sorumlu olduğu hastalar (p1, p3) sayılmamalı: ' || r::text;

  -- 10) detay + pano içeriği
  r := pg_temp.call(format('select public.devir_patient(%L, %L)', tok_b, p1));
  assert jsonb_array_length(r->'items') = 4 and jsonb_array_length(r->'vitals') = 1 and jsonb_array_length(r->'stays') = 3, 'detay';
  assert jsonb_array_length(r->'events') >= 6, 'olaylar: ' || jsonb_array_length(r->'events');
  board := pg_temp.call(format('select public.devir_board(%L)', tok_b));
  assert jsonb_array_length(board->'patients') = 3 and jsonb_array_length(board->'items') = 4, 'pano hasta/iş';
  assert jsonb_array_length(board->'last_vitals') = 1, 'son vital';

  -- 11) çıkış, geçmiş, yeniden açma, yatak geçmişi
  r := pg_temp.call(format($q$select public.devir_discharge(%L, %L, 'admit', 'Kardiyoloji servisi')$q$, tok_b, p1));
  assert (select status from public.patients where id = p1) = 'discharged' and (select bed_id from public.patients where id = p1) is null, 'çıkış';
  e := pg_temp.err(format($q$select public.devir_discharge(%L, %L, 'admit')$q$, tok_b, p1));
  assert e like 'P0002|%', 'iki kez çıkış verilememeli';
  r := pg_temp.call(format('select public.devir_history(%L)', tok_b));
  assert jsonb_array_length(r->'discharged') = 1 and r->'discharged'->0->>'outcome' = 'admit', 'geçmiş';
  r := pg_temp.call(format('select public.devir_bed_history(%L, %L)', tok_b, s1));
  assert jsonb_array_length(r) = 1 and r->0->>'initials' = 'A.Y.', 'S1 geçmişi: ' || r::text;
  e := pg_temp.err(format('select public.devir_reopen(%L, %L, %L)', tok_b, p1, k1));
  assert e like '23505|%', 'dolu yatağa yeniden açılmamalı: ' || e;
  r := pg_temp.call(format('select public.devir_reopen(%L, %L, %L)', tok_b, p1, s1));
  assert (select bed_label from public.patients where id = p1) = 'S1', 'yeniden açma';

  -- 12) yetki: üye yönetici işlemi yapamaz; başka servisin verisi görünmez
  e := pg_temp.err(format('select public.devir_admin(%L)', tok_b));
  assert e like '42501|%', 'üye yönetici panelini açamamalı: ' || e;
  e := pg_temp.err(format($q$select public.devir_save_area(%L, '{"name":"Yeşil"}')$q$, tok_b));
  assert e like '42501|%', 'üye alan ekleyememeli';
  e := pg_temp.err(format('select public.devir_delete_patient(%L, %L)', tok_b, p1));
  assert e like '42501|%', 'üye başkasının ekledi kaydı silememeli: ' || e;
  ws2 := pg_temp.call($q$select public.devir_create_workspace('Başka Servis', 'Yabancı', null, '[{"name":"Servis","color":"blue","beds":3,"prefix":""}]')$q$);
  tok_other := ws2->>'token';
  board := pg_temp.call(format('select public.devir_board(%L)', tok_other));
  assert jsonb_array_length(board->'beds') = 3 and board->'beds'->0->>'label' = '1', 'önek boşken yatak 1,2,3';
  e := pg_temp.err(format('select public.devir_patient(%L, %L)', tok_other, p1));
  assert e like 'P0002|%', 'başka servis hastayı görememeli: ' || e;
  e := pg_temp.err(format($q$select public.devir_update_patient(%L, %L, '{"plan":"hack"}')$q$, tok_other, p1));
  assert e like 'P0002|%', 'başka servis hastayı değiştirememeli';
  e := pg_temp.err(format('select public.devir_move(%L, %L, %L)', tok_a, p3, (board->'beds'->0->>'id')));
  assert e like 'P0002|%', 'başka servisin yatağına taşınamamalı: ' || e;
  e := pg_temp.err(format('select public.devir_board(%L)', repeat('a', 64)));
  assert e like '28000|%', 'geçersiz anahtar 28000: ' || e;

  -- 13) yönetici: alan/yatak/kod/üye
  r := pg_temp.call(format($q$select public.devir_save_area(%L, '{"name":"Yeşil Alan","color":"green"}')$q$, tok_a));
  area_new := (r->>'id')::uuid;
  r := pg_temp.call(format($q$select public.devir_add_beds(%L, %L, array['Y1','Y2','Y3'])$q$, tok_a, area_new));
  assert (r->>'count')::int = 3, 'yatak ekleme';
  e := pg_temp.err(format($q$select public.devir_add_beds(%L, %L, array['Y1'])$q$, tok_a, area_new));
  assert e like '23505|%', 'aynı adlı yatak: ' || e;
  select id into bed_new from public.beds where area_id = area_new and label = 'Y3';
  r := pg_temp.call(format($q$select public.devir_save_bed(%L, '{"id":"%s","label":"Koridor 1"}')$q$, tok_a, bed_new));
  assert r->>'label' = 'Koridor 1', 'yatak yeniden adlandırma';
  e := pg_temp.err(format('select public.devir_delete_bed(%L, %L)', tok_a, s1));
  assert e like 'P0001|%', 'dolu yatak silinmemeli: ' || e;
  r := pg_temp.call(format('select public.devir_delete_bed(%L, %L)', tok_a, bed_new));
  e := pg_temp.err(format('select public.devir_delete_area(%L, %L)', tok_a, (select area_id from public.beds where id = s1)));
  assert e like 'P0001|Bu alanda yatan%', 'dolu alan silinmemeli: ' || e;
  r := pg_temp.call(format('select public.devir_delete_area(%L, %L)', tok_a, area_new));
  assert not exists (select 1 from public.beds where area_id = area_new), 'boş alan yataklarıyla silinmeli';
  r := pg_temp.call(format('select public.devir_rotate_code(%L, %L)', tok_a, 'invite'));
  assert r->>'code' <> inv, 'kod yenilendi';
  r := pg_temp.call(format('select public.devir_join(%L, %L)', inv, 'Geç Kalan'));
  assert not (r->>'ok')::boolean, 'eski davet kodu çalışmamalı';
  r := pg_temp.call(format('select public.devir_admin(%L)', tok_a));
  assert jsonb_array_length(r->'members') = 3, 'üye listesi: ' || jsonb_array_length(r->'members');
  e := pg_temp.err(format($q$select public.devir_set_member(%L, %L, '{"role":"admin"}')$q$, tok_a, me_b));
  assert e like 'NOERROR|%', 'rol değiştir';
  r := pg_temp.call(format('select public.devir_remove_all_members(%L)', tok_a));
  assert (r->>'count')::int = 0, 'tüm üyeler yönetici olunca kimse çıkmamalı';
  e := pg_temp.err(format($q$select public.devir_set_member(%L, %L, '{"role":"member"}')$q$, tok_a, me_b));
  r := pg_temp.call(format('select public.devir_remove_all_members(%L)', tok_a));
  assert (r->>'count')::int = 1, 'yönetici olmayan 1 üye çıkmalı';
  e := pg_temp.err(format('select public.devir_board(%L)', tok_b));
  assert e like '28000|%', 'çıkarılan üyenin anahtarı geçersiz olmalı';
  assert (select responsible_member_id from public.patients where id = p2) is null, 'çıkan üyenin sorumluluğu boşalmalı';

  -- 14) son yönetici ayrılınca devretme; son üye ayrılınca servis silinir
  r := pg_temp.call(format('select public.devir_leave(%L)', tok_adm2));
  assert not (r->>'workspace_deleted')::boolean, 'ayrılma';
  r := pg_temp.call(format('select public.devir_leave(%L)', tok_other));
  assert (r->>'workspace_deleted')::boolean, 'son üye ayrılınca servis silinmeli';
  assert not exists (select 1 from public.workspaces where id = (ws2->>'workspace_id')::uuid), 'servis silindi';

  -- 15) benim servislerim
  r := pg_temp.call(format('select public.devir_my_workspaces(array[%L, %L, %L])', tok_a, tok_b, 'kısa'));
  assert jsonb_array_length(r) = 1 and r->0->>'name' = 'SBÜ Acil İntern', 'yalnızca geçerli anahtar: ' || r::text;

  -- 16) saklama süresi temizliği

  update public.patients set status = 'discharged', bed_id = null, discharged_at = now() - interval '8 days' where id = p2;
  perform devir_private.cleanup();
  assert not exists (select 1 from public.patients where id = p2), 'süresi dolan kayıt silinmeli';
  assert not exists (select 1 from public.events where patient_id = p2), 'olayları da silinmeli';
  assert exists (select 1 from public.patients where id = p1), 'aktif kayıt kalmalı';

  -- 17) hız sınırı (yanlış kod)
  for i in 1 .. 21 loop
    r := pg_temp.call(format('select public.devir_join(%L, %L)', 'YANLIS' || i, 'x'));
  end loop;
  assert r->>'error' like 'Çok fazla%', 'hız sınırı: ' || r::text;
  -- başka IP etkilenmez
  perform set_config('request.headers', '{"x-forwarded-for":"10.9.9.9"}', true);
  r := pg_temp.call(format('select public.devir_join(%L, %L)', 'YANLIS', 'x'));
  assert r->>'error' like 'Bu kodla%', 'başka IP sınırlanmamalı: ' || r::text;

  -- 18) canlı sinyal
  assert (select count(*) from realtime.sent where topic like 'devir:%' and not private) > 10, 'realtime.send çağrıldı';
  assert not exists (select 1 from realtime.sent where payload ? 'initials' or payload::text like '%Göğüs%'), 'kanala hasta verisi gitmemeli';

  raise warning 'TUM TESTLER GECTI';
end $$;
