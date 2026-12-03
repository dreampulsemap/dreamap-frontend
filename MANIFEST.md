# MANIFEST — Devir: acil ve servis için hasta devir-teslim panosu

Tarih: 3 Aralık 2026
Baz: `main` @ f8cfa69
Adres: **https://www.lunosfer.com/devir**
Build: `npm ci && next build` hatasız. Yerel Postgres'e karşı 18 grup SQL
güvenlik/davranış testi ve headless Chrome'da iki kullanıcıyla 31 adımlık uçtan
uca test geçti (sayfa hatası 0).

Lunosfer'e dokunan değişiklik yalnızca `_app.js`, `_document.js`, `package.json`
(+`qrcode-generator`) ve `.env.example`. Geri kalan her şey yeni dosya.

## Ne yapıyor

- **Servis kur, kodla davet et.** Alanları ve yatak sayılarını kuran kişi belirler
  (varsayılan Sarı 12 + Kırmızı 12, S1…S12 / K1…K12). Kuran yönetici olur.
  8 haneli davet kodu, bağlantı ve QR ile katılım. Ayrı 10 haneli yönetici kodu:
  telefon değişirse ya da veri silinirse yönetici olarak geri girmek için.
- **Pano.** Alan alan yataklar. Kartta: baş harf, yaş/cinsiyet, şikayet, durum
  (Stabil sessiz; Dikkat amber, Kritik kırmızı çerçeve), acilde kalış (8 sa
  sonra amber, 24 sa sonra kırmızı), bekleyen tetkik/konsültasyon/görev sayısı
  (gecikmiş kırmızı), alerji, antikoagülan, izolasyon etiketi, planlanan çıkış,
  sorumlu kişi. Süzgeç: Benim, Kritik ve dikkat, Bekleyen işi olan. Arama.
  Yatak bekleyenler (koridor, sedye) ayrı bölümde.
- **Hasta dosyası.** Şikayet, ön tanı, uyarılar, alerji, anamnez, kronik
  hastalıklar, özgeçmiş, ilaçlar, fizik muayene ("normal muayene şablonu"),
  yapılanlar ("saat ekle" ile [14:35] damgası), plan, **dikkat / eğer-ise**,
  planlanan çıkış. Tetkik, konsültasyon ve görevler hızlı seçimle eklenir;
  sonuç, "anormal" işareti, kontrol saati, kimin yapacağı tutulur. Vitaller
  başucu monitörü renkleriyle ve trend tablosuyla. Notlar ve zaman çizelgesi
  (kim, neyi, ne zaman değiştirdi), yatak geçmişi.
- **Otomatik kayıt ve çakışma koruması.** Yazmayı bırakınca kaydeder. İki kişi
  aynı alanı aynı anda düzenlerse üzerine yazmaz; iki sürümü gösterip
  "benimkini kaydet / onlarınkini al / ikisini birleştir" sordurur.
- **Taşı, yer değiştir, çıkış.** Dolu yatağa taşımak iki hastayı yer
  değiştirir. Çıkış türleri: taburcu, servise yatış, yoğun bakım, sevk, ex,
  isteğiyle ayrıldı, haber vermeden ayrıldı, diğer. Yanlış çıkış geri alınabilir.
- **Devir özeti (I-PASS düzeni).** Durum, özet, uyarı, son vital, sonuçlar,
  bekleyenler, plan, dikkat. Hasta tek tek ya da **alan topluca devralınır**,
  başkasına devredilir. Kopyala (düz metin) ve yazdır.
- **Bekleyen işler.** Tüm hastaların işleri saatine göre: gecikmiş, bir saat
  içinde, saatli, saatsiz. "Bana düşenler". Alt menüde gecikmiş rozeti.
- **Geçmiş.** Çıkışlar (son 24 saatin istatistiği: açılan kayıt, çıkış türleri,
  ortanca kalış), yatak bazında kim yattı, tüm hareketler.
- **Öğrenme notları.** Vakalardan çıkan dersler; hasta kaydından bağımsız,
  silinmez.
- **Canlı.** Değişiklikler diğer telefonlara anında düşer; üstte kimin açık
  olduğu görünür. Canlı kanal kurulamazsa 15 sn'de bir, sekmeye dönünce hemen
  yeniler; bağlantı yoksa uyarır.
- **Yönetim.** Alan ekle, sil, sırala, renk değiştir. Yatak ekle (ön ek +
  numara, toplu), yeniden adlandır, kaldır. Üyeleri yönetici yap, çıkar;
  **rotasyon değişiminde yönetici olmayanları tek tuşla çıkar.** Davet ve
  yönetici kodunu yenile. Saklama süresi. Servisi sil.
- Gece modu (telefona göre ya da elle), ana ekrana eklenebilir (PWA, ayrı
  "Devir" simgesi), erişilebilir etiketler, yazdırma düzeni.

## Mimari

- **Ayrı Supabase projesi**: `devir` (`datijtuthverlinpmcoc`, Frankfurt, ücretsiz).
  Hasta verisi Lunosfer veritabanıyla aynı yerde durmuyor; Lunosfer'in auth
  kullanıcılarına, tetikleyicilerine, yedeklerine karışmıyor.
- **Supabase Auth yok.** Kodla katılan her cihaz 64 haneli üye anahtarı alır
  (veritabanında yalnızca SHA-256 özeti). Tablolar API'ye kapalı; istemci
  yalnızca anahtarı doğrulayan `devir_*` RPC'lerini çağırır. Kod tahmini IP
  başına saatte 20 hatayla sınırlı (31⁸ ≈ 850 milyar olasılık).
- **Canlı sinyal hasta verisi taşımaz**: kanala yalnızca "şu hasta değişti"
  gider, ekran veriyi RPC ile çeker.
- Lunosfer kabuğu (`_app.js`) `/devir` sayfalarında devre dışı: menüler,
  tanıtım turu, oyun katmanı ve **PostHog analitiği yüklenmez** (oturum
  kaydı hasta ekranlarını görmesin). `_document.js` `/devir` için ayrı
  manifest/simge veriyor, 600 KB'lık küre betiğini yüklemiyor.
- Yazı tipi Atkinson Hyperlegible Next (benzer karakterleri ayırt etmek için
  tasarlanmış), siteden sunuluyor: Google'a istek gitmiyor.

## Kişisel veri (KVKK)

- Ad-soyad, TC, protokol no alanı yok. Baş harf alanına ad yazılırsa kabul
  etmiyor; metinlerde 11 haneli numara ya da telefon görürse uyarıyor.
- Çıkışı verilen kayıtlar servisin saklama süresi dolunca (varsayılan 7 gün,
  1–30 gün) tüm işleri, vitalleri ve notlarıyla kalıcı silinir. 30 gündür
  dokunulmamış aktif kayıt, 45 gündür açmayan (yönetici olmayan) üye, 2 günlük
  giriş denemesi kayıtları da silinir.
- IP adresi saklanmaz; hız sınırı için yalnızca tuzlu özeti 2 gün tutulur.
- Resmi kayıt değildir; hastanenin bilgi işlem / KVKK politikasını ekip
  kendisi değerlendirmeli.

## Bekleyen tek adım: `supabase/devir/002_devir_silme.sql`

Supabase MCP aracı gövdesinde `DELETE` geçen fonksiyonlar için kullanıcı onayı
istiyor; mobil uygulama bu onayı gösteremediği için otomatik iptal oldu. Bu
dosya uygulanana kadar **saklama süresi temizliği çalışmaz** ve şu işlemler
"henüz etkin değil" der: kayıt/iş/vital/not/öğrenme notu silme, servisten
ayrılma (cihazdan çıkış yine çalışır), üye çıkarma, alan ve servis silme.
Uygulamak için: Supabase → devir projesi → SQL Editor → dosyanın içeriğini
yapıştır → Run. (Ya da bilgisayardan bu sohbette "onaylıyorum" de.)

## Dosyalar

Yeni:
- `pages/devir/index.js` — giriş: servislerim, kodla katıl, servis kur.
- `pages/devir/[ws]/index.js` — pano.
- `pages/devir/[ws]/hasta/[id].js` — hasta dosyası sayfası.
- `pages/devir/[ws]/ozet.js` — devir özeti.
- `pages/devir/[ws]/isler.js` — bekleyen işler.
- `pages/devir/[ws]/gecmis.js` — çıkışlar, yatak geçmişi, hareketler.
- `pages/devir/[ws]/notlar.js` — öğrenme notları.
- `pages/devir/[ws]/ayarlar.js` — davet, görünüm, profil, yönetim.
- `components/devir/` — `Shell` (tema, yazı tipi, bildirim), `ui`, `WorkspaceLayout`,
  `BedCard`, `PatientDetail`, `EditableText` (otomatik kayıt + çakışma),
  `sheets` (hasta ekle, taşı, çıkış, devret, istem, vital), `QrCode`.
- `lib/devir/` — `client` (Supabase, hata sınıflama), `store` (canlı pano deposu),
  `session` (cihazdaki üyelikler), `format` (Türkçe biçim, devir metni), `constants`.
- `public/devir/` — simgeler, yazı tipi (+OFL lisansı); `public/devir.webmanifest`.
- `supabase/devir/` — SQL dosyaları, README, yerel testler.

Değişen:
- `pages/_app.js` — `/devir` için kabuksuz, analitiksiz erken dönüş.
- `pages/_document.js` — `/devir` için manifest/simge, küre betiği yok.
- `package.json`, `package-lock.json` — `qrcode-generator` (QR, yalnızca davet ekranında yüklenir).
- `.env.example` — isteğe bağlı `NEXT_PUBLIC_DEVIR_SUPABASE_URL/KEY`.

## Bilinen sınırlar

- Supabase ücretsiz projeleri 7 gün hiç istek gelmezse duraklatır; ekip her gün
  kullandıkça sorun yok. Durursa Supabase panelinden "Restore". Organizasyonda
  artık 2 ücretsiz proje dolu.
- Supabase Realtime bu ortamdan denenemedi (Supabase'e ağ erişimi yok); kanal
  kurulamazsa uygulama 15 sn'de bir yeniler, üstteki nokta amber yanar.
- Aynı cihazı paylaşan iki kişi aynı isimle görünür; ortak bilgisayarda işi
  bitirince "Servisten ayrıl".
