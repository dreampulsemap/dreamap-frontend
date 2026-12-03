import { Html, Head, Main, NextScript } from 'next/document'
import Script from 'next/script'

// İngilizce rehberler (/dream-meanings/*) <html lang="tr"> ile sunuluyordu;
// arama motorları ve ekran okuyucular sayfayı Türkçe sanıyordu. Sayfa yoluna
// göre dil veriliyor; geri kalan sayfalar eskisi gibi "tr".
const EN_PAGE_PREFIXES = ['/dream-meanings']

export default function Document(props) {
  const page = props?.__NEXT_DATA__?.page || ''
  const htmlLang = EN_PAGE_PREFIXES.some((p) => page.startsWith(p)) ? 'en' : 'tr'
  // /devir (hasta devir-teslim panosu) ayrı bir uygulama: kendi manifesti ve
  // simgesi var, Lunosfer'in küre betiğine (≈600 KB) ihtiyacı yok.
  const isDevir = page === '/devir' || page.startsWith('/devir/')
  return (
    <Html lang={htmlLang}>
      <Head>
        {/* viewport/theme-color BİLEREK burada değil, _app.js'te next/head ile
            veriliyor: Next.js Pages Router, sayfa seviyesinde next/head ile bir
            viewport meta'sı görmezse KENDİ varsayılan `width=device-width`
            meta'sını enjekte ediyor. Bu enjeksiyon _document.js'i hesaba
            katmıyor, yani burada özel bir viewport tanımlamak yeni bir <meta>
            EKLEMİYOR, ikinci/çakışan bir tane daha ekliyordu — tarayıcı ilk
            gördüğünü (Next'in varsayılanını) kullanıp maximum-scale=1 ve
            viewport-fit=cover'ı (notch/safe-area için) sessizce yok sayıyordu. */}
        {/* Pinterest site doğrulaması (lunosfer.com "üzerine alma"): pinlerde
            marka adı/analizler için. Kaldırılırsa doğrulama düşer. */}
        <meta name="p:domain_verify" content="e5bf078ee31df3c1f988bad9f2648261" />
        <link rel="manifest" href={isDevir ? '/devir.webmanifest' : '/manifest.webmanifest'} />
        <link rel="icon" href={isDevir ? '/devir/icon-192.png' : '/favicon.ico'} sizes={isDevir ? '192x192' : 'any'} />
        <link rel="apple-touch-icon" href={isDevir ? '/devir/apple-touch-icon.png' : '/apple-touch-icon.png'} />
        {/* Globe.gl — jsDelivr CDN. Kendi Three.js kopyasını dahili bundle
            ediyor (globe.controls() ile kendi kontrollerini de yönetiyor),
            bu yüzden ayrı bir three.min.js script'i GEREKMİYOR — önceden
            ikisi birlikte yükleniyordu ve bu, konsolda "Multiple instances
            of Three.js being imported" uyarısına + r160'ta kaldırılacak
            deprecated non-module script uyarısına yol açıyordu (ayrıca her
            sayfada ~600KB'lık gereksiz senkron bir script daha demekti).

            ÖNEMLİ: next/document Head'inde ham <script> yerine next/script
            kullanılıyor. Next.js'in kendi dokümantasyonu ham <script>
            etiketini burada kullanmamayı söylüyor — tarayıcı bunu HTML
            parse sırasında hemen, React'ın hydration zamanlamasından
            habersiz şekilde çalıştırıyordu. strategy="beforeInteractive",
            Next'in kendi script yükleme mekanizmasıyla senkronize çalışıp
            hydration'dan hemen önce, öngörülebilir bir sırada çalışmasını
            garanti ediyor — tüm sayfalarda gereken (MiniGlobe anasayfada
            her zaman render oluyor) global bir script için Next'in önerdiği
            tam olarak bu. */}
        {!isDevir && (
          <Script src="https://cdn.jsdelivr.net/npm/globe.gl@2.33.0/dist/globe.gl.min.js" strategy="beforeInteractive" />
        )}
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
