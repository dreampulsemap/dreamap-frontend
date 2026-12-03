// Devir — hızlı seçim listeleri (telefonda yazmayı azaltmak için).
// Doz içermez: kayıt aracı, order/reçete aracı değil.

export const COMPLAINT_CHIPS = [
  'Göğüs ağrısı',
  'Nefes darlığı',
  'Karın ağrısı',
  'Baş ağrısı',
  'Baş dönmesi',
  'Bilinç değişikliği',
  'Senkop',
  'Çarpıntı',
  'Ateş',
  'Bulantı-kusma',
  'Halsizlik',
  'Travma',
  'Düşme',
  'Güç kaybı',
  'Konvülziyon',
  'Hipertansiyon',
  'Hiperglisemi',
  'Alerjik reaksiyon',
  'Zehirlenme',
  'Böğür ağrısı',
  'GİS kanama',
  'Bel ağrısı',
]

export const TEST_CHIPS = [
  'Hemogram',
  'Biyokimya',
  'CRP',
  'Troponin',
  'D-dimer',
  'Kan gazı',
  'Koagülasyon',
  'TİT',
  'Kan grubu',
  'Laktat',
  'BNP',
  'Prokalsitonin',
  'Kültür',
  'β-hCG',
  'Amilaz-lipaz',
  'EKG',
  'AC grafisi',
  'Direkt grafi',
  'Beyin BT',
  'Toraks BT',
  'Abdomen BT',
  'BT anjiyo',
  'USG',
  'Doppler USG',
  'EKO',
  'MR',
]

export const CONSULT_CHIPS = [
  'Kardiyoloji',
  'Nöroloji',
  'Genel Cerrahi',
  'Ortopedi',
  'İç Hastalıkları',
  'Göğüs Hastalıkları',
  'Nefroloji',
  'Gastroenteroloji',
  'Üroloji',
  'KBB',
  'Göz',
  'Beyin Cerrahisi',
  'KVC',
  'Göğüs Cerrahisi',
  'Kadın Doğum',
  'Psikiyatri',
  'Enfeksiyon',
  'Plastik Cerrahi',
  'Anestezi-YBÜ',
  'Hematoloji',
  'Dermatoloji',
  'Çocuk',
]

export const TASK_CHIPS = [
  'Kontrol EKG',
  'Kontrol troponin',
  'Kontrol kan gazı',
  'Vital takibi',
  'KŞ takibi',
  'Sonuçlara bak',
  'Hasta yakınını bilgilendir',
  'Kontrol muayene',
  'Epikriz',
  'Yatış işlemleri',
  'Sevk işlemleri',
  'Reçete',
]

export const COMORBIDITY_CHIPS = [
  'HT',
  'DM',
  'KAH',
  'KKY',
  'AF',
  'KOAH',
  'Astım',
  'KBY',
  'SVO',
  'Hipotiroidi',
  'Hiperlipidemi',
  'Malignite',
  'Demans',
  'Epilepsi',
  'Siroz',
  'BPH',
  'Psikiyatrik hastalık',
]

export const FLAG_CHIPS = [
  'Antikoagülan',
  'İzolasyon',
  'Düşme riski',
  'Gebe',
  'Ajitasyon',
  'O₂ desteği',
  'Monitörde',
  'Oral kapalı',
]

export const TITLE_CHIPS = ['İntern', 'Asistan', 'Uzman', 'Hemşire']

export const EXAM_TEMPLATE = [
  'Genel durum iyi, bilinç açık, koopere, oryante. GKS 15.',
  'Akciğer: bilateral solunum sesleri doğal, ral/ronküs yok.',
  'Kalp: S1 S2 doğal, ritmik, ek ses/üfürüm yok.',
  'Batın: rahat, hassasiyet, defans, rebound yok.',
  'Ekstremite: ödem yok, periferik nabızlar alınıyor.',
  'Nörolojik: lateralizan bulgu yok, ense sertliği yok.',
].join('\n')

export const RETENTION_OPTIONS = [
  [24, '1 gün'],
  [72, '3 gün'],
  [168, '7 gün'],
  [336, '14 gün'],
  [720, '30 gün'],
]

export const DEFAULT_AREAS = [
  { name: 'Sarı Alan', color: 'yellow', beds: 12, prefix: 'S' },
  { name: 'Kırmızı Alan', color: 'red', beds: 12, prefix: 'K' },
]
