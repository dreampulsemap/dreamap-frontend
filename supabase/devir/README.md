# Devir — veritabanı

Supabase projesi: **devir** (`datijtuthverlinpmcoc`, eu-central-1 Frankfurt).
Lunosfer veritabanından (`hhtoezrhvipiketlelqh`) tamamen ayrıdır.

| Dosya | İçerik | Durum |
|---|---|---|
| `001_devir.sql` | Tablolar, RLS kilidi, yardımcılar, silme içermeyen 42 RPC | Canlıda (3 Ara 2026) |
| `002_devir_silme.sql` | Silme içeren 11 fonksiyon, saatlik temizlik (pg_cron), ek yetki kilidi | Onay bekliyor |
| `test/00_yerel_iskele.sql` + `test/test_rpc.sql` | Yerel Postgres'te 18 grup güvenlik/davranış testi | — |

## Erişim modeli

- Supabase Auth yok. Servise kodla katılan her cihaz 64 haneli bir üye anahtarı alır;
  veritabanında yalnızca SHA-256 özeti durur.
- Tablolar API'ye kapalıdır (RLS açık, politika yok). İstemci yalnızca
  `public.devir_*` RPC'lerini çağırır; her biri anahtarı doğrular ve üyenin
  servisine ait olmayan hiçbir satıra dokunmaz.
- Canlı güncelleme: `realtime.send` ile `devir:<realtime_key>` konusuna yalnızca
  `{p: hasta_id}` sinyali gider. Hasta verisi kanaldan geçmez.

## 002'yi uygulamak

Supabase SQL Editor → `002_devir_silme.sql` içeriğini yapıştır → Run.
Tekrar çalıştırmak zararsızdır (`create or replace`, `cron.schedule` aynı adla günceller).

## Yerel test

```bash
createdb devir_test
psql -d devir_test -f test/00_yerel_iskele.sql
psql -d devir_test -f 001_devir.sql
sed '/pg_cron\|cron.schedule/d' 002_devir_silme.sql | psql -d devir_test
psql -d devir_test -f test/test_rpc.sql   # → WARNING: TUM TESTLER GECTI
```
