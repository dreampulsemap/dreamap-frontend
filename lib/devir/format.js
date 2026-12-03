// Devir — Türkçe biçimlendirme, etiketler ve devir metni.

export const SEVERITY = { stable: 'Stabil', watch: 'Dikkat', critical: 'Kritik' }

export const DISPOSITION = {
  pending: 'Belirsiz',
  observe: 'Gözlem',
  discharge: 'Taburcu planı',
  admit: 'Servis yatışı',
  icu: 'Yoğun bakım',
  transfer: 'Sevk',
}
export const DISPOSITION_SHORT = {
  observe: 'Gözlem',
  discharge: 'Taburcu',
  admit: 'Yatış',
  icu: 'YBÜ',
  transfer: 'Sevk',
}

export const OUTCOME = {
  discharge: 'Taburcu',
  admit: 'Servise yatış',
  icu: 'Yoğun bakıma yatış',
  transfer: 'Sevk',
  ex: 'Ex',
  ama: 'İsteğiyle ayrıldı',
  left: 'Haber vermeden ayrıldı',
  other: 'Diğer',
}

export const KIND = { test: 'Tetkik', consult: 'Konsültasyon', task: 'Görev' }
export const KIND_PLURAL = { test: 'Tetkikler', consult: 'Konsültasyonlar', task: 'Görevler' }

export const FIELD = {
  initials: 'Baş harfler',
  age: 'Yaş',
  sex: 'Cinsiyet',
  flags: 'Uyarılar',
  complaint: 'Şikayet',
  history: 'Anamnez',
  comorbidities: 'Kronik hastalıklar',
  pmh_note: 'Özgeçmiş',
  medications: 'İlaçlar',
  allergies: 'Alerji',
  exam: 'Fizik muayene',
  assessment: 'Ön tanı',
  done_text: 'Yapılanlar',
  plan: 'Plan',
  watch_for: 'Dikkat edilecekler',
  disposition_note: 'Çıkış/yatış notu',
  arrived_at: 'Geliş saati',
}

export const AREA_COLORS = [
  ['yellow', 'Sarı'],
  ['red', 'Kırmızı'],
  ['green', 'Yeşil'],
  ['blue', 'Mavi'],
  ['purple', 'Mor'],
  ['orange', 'Turuncu'],
  ['pink', 'Pembe'],
  ['gray', 'Gri'],
]

export const trUpper = (s) => String(s || '').toLocaleUpperCase('tr-TR')

export function ageSex(p) {
  if (!p) return ''
  const a = p.age === null || p.age === undefined || p.age === '' ? '' : String(p.age)
  return `${a}${p.sex || ''}`
}

export function personLine(p) {
  return [p.initials, ageSex(p)].filter(Boolean).join(' ')
}

const pad = (n) => String(n).padStart(2, '0')

export function fmtClock(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

export function fmtDay(iso, now = new Date()) {
  const d = new Date(iso)
  if (sameDay(d, now)) return 'Bugün'
  const y = new Date(now)
  y.setDate(now.getDate() - 1)
  if (sameDay(d, y)) return 'Dün'
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}

export function fmtDateTime(iso, now = new Date()) {
  if (!iso) return ''
  const day = fmtDay(iso, now)
  return day === 'Bugün' ? fmtClock(iso) : `${day} ${fmtClock(iso)}`
}

// "45 dk", "3 sa 20 dk", "2 g 4 sa"
export function fmtDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) ms = 0
  const min = Math.floor(ms / 60000)
  if (min < 60) return `${min} dk`
  const h = Math.floor(min / 60)
  const m = min % 60
  if (h < 24) return m ? `${h} sa ${m} dk` : `${h} sa`
  const d = Math.floor(h / 24)
  const rh = h % 24
  return rh ? `${d} g ${rh} sa` : `${d} g`
}

export function fmtSince(iso, now = Date.now()) {
  if (!iso) return ''
  const diff = now - new Date(iso).getTime()
  if (diff < 60000) return 'az önce'
  if (diff < 3600000) return `${Math.floor(diff / 60000)} dk önce`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} sa önce`
  return fmtDateTime(iso)
}

// Acilde kalış rengi: 8 saat sonrası dikkat, 24 saat sonrası kritik.
export function losLevel(arrivedIso, now = Date.now()) {
  const h = (now - new Date(arrivedIso).getTime()) / 3600000
  if (h >= 24) return 'critical'
  if (h >= 8) return 'watch'
  return 'normal'
}

// Hasta yazma alanlarında kimlik sızmasın diye uyarı.
export function privacyWarning(text) {
  const t = String(text || '')
  if (/(^|\D)[1-9]\d{10}(\D|$)/.test(t.replace(/\s/g, ''))) {
    return '11 haneli bir numara var. TC kimlik numarası yazmayın.'
  }
  if (/(^|\D)0?5\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}(\D|$)/.test(t)) {
    return 'Telefon numarası gibi görünüyor. Hasta veya yakını iletişim bilgisi yazmayın.'
  }
  return null
}

// Baş harf alanına tam ad yazılmasını engeller.
export function initialsProblem(v) {
  const t = String(v || '').trim()
  if (!t) return 'Baş harfleri yazın (ör. A.Y.).'
  if (/[A-Za-zÇĞİIÖŞÜçğıiöşü]{3,}/.test(t)) return 'Yalnızca baş harfler: ad-soyad yazmayın (ör. A.Y.).'
  return null
}

export function vitalsLine(v) {
  if (!v) return ''
  const parts = []
  if (v.sbp || v.dbp) parts.push(`TA ${v.sbp ?? '?'}/${v.dbp ?? '?'}`)
  if (v.hr) parts.push(`Nabız ${v.hr}`)
  if (v.spo2) parts.push(`SpO₂ %${v.spo2}`)
  if (v.rr) parts.push(`SS ${v.rr}`)
  if (v.temp) parts.push(`Ateş ${v.temp}`)
  if (v.glucose) parts.push(`KŞ ${v.glucose}`)
  if (v.gcs) parts.push(`GKS ${v.gcs}`)
  if (v.pain !== null && v.pain !== undefined) parts.push(`Ağrı ${v.pain}/10`)
  return parts.join(', ')
}

export function memberName(members, id) {
  if (!id) return null
  return (members || []).find((m) => m.id === id)?.display_name || null
}

export function nameInitials(name) {
  const parts = String(name || '?')
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  const first = parts[0]?.[0] || '?'
  const second = parts.length > 1 ? parts[parts.length - 1][0] : parts[0]?.[1] || ''
  return trUpper(first + second)
}

export function itemDue(item, now = Date.now()) {
  if (!item.due_at || item.status !== 'pending') return null
  const t = new Date(item.due_at).getTime()
  if (t < now) return 'overdue'
  if (t - now < 3600000) return 'soon'
  return 'later'
}

// I-PASS düzeninde düz metin devir notu (kopyala / epikriz yardımı).
export function handoverText(p, items = [], lastVital = null, members = [], now = Date.now()) {
  const lines = []
  const head = [p.bed_id ? p.bed_label : 'Yatak bekliyor', personLine(p)].filter(Boolean).join(' ')
  const sev = p.severity && p.severity !== 'stable' ? ` [${SEVERITY[p.severity]}]` : ''
  lines.push(`${head}${sev}, acilde ${fmtDuration(now - new Date(p.arrived_at).getTime())}`)
  if (p.complaint) lines.push(`Şikayet: ${p.complaint}`)
  if (p.assessment) lines.push(`Ön tanı: ${p.assessment}`)
  const pmh = [...(p.comorbidities || []), p.pmh_note].filter(Boolean).join(', ')
  if (pmh) lines.push(`Özgeçmiş: ${pmh}`)
  if (p.medications) lines.push(`İlaçlar: ${p.medications}`)
  if (p.allergies) lines.push(`Alerji: ${p.allergies}`)
  if ((p.flags || []).length) lines.push(`Uyarılar: ${p.flags.join(', ')}`)
  if (p.history) lines.push(`Anamnez: ${p.history}`)
  if (p.exam) lines.push(`Fizik muayene: ${p.exam}`)
  if (lastVital) lines.push(`Son vital (${fmtClock(lastVital.taken_at)}): ${vitalsLine(lastVital)}`)
  if (p.done_text) lines.push(`Yapılanlar: ${p.done_text}`)
  const results = items.filter((i) => i.status === 'done' && i.kind !== 'task' && i.result)
  if (results.length) lines.push(`Sonuçlar: ${results.map((i) => `${i.title}: ${i.result}`).join('; ')}`)
  const pending = items.filter((i) => i.status === 'pending')
  if (pending.length) {
    lines.push(
      `Bekleyen: ${pending
        .map((i) => `${i.title}${i.kind === 'consult' ? ' kons.' : ''}${i.due_at ? ` (${fmtClock(i.due_at)})` : ''}`)
        .join(', ')}`
    )
  }
  if (p.plan) lines.push(`Plan: ${p.plan}`)
  if (p.watch_for) lines.push(`Dikkat: ${p.watch_for}`)
  if (p.disposition && p.disposition !== 'pending') {
    lines.push(`Planlanan: ${DISPOSITION[p.disposition]}${p.disposition_note ? ` (${p.disposition_note})` : ''}`)
  }
  const resp = memberName(members, p.responsible_member_id)
  if (resp) lines.push(`Sorumlu: ${resp}`)
  return lines.join('\n')
}

const OUT_VERB = {
  discharge: 'taburcu edildi',
  admit: 'servise yatırıldı',
  icu: 'yoğun bakıma yatırıldı',
  transfer: 'sevk edildi',
  ex: 'ex oldu',
  ama: 'isteğiyle ayrıldı',
  left: 'haber vermeden ayrıldı',
  other: 'çıkış yapıldı',
}

// Zaman çizelgesi ve hareketler için tek cümlelik açıklama.
export function describeEvent(e) {
  const d = e.data || {}
  switch (e.type) {
    case 'admit':
      return d.bed ? `${d.bed} yatağına eklendi` : 'Yatak bekleyenlere eklendi'
    case 'update':
      return `${(d.fields || []).map((f) => FIELD[f] || f).join(', ')} güncellendi`
    case 'severity':
      return `Durum: ${SEVERITY[d.from] || d.from} → ${SEVERITY[d.to] || d.to}`
    case 'disposition':
      return `Planlanan çıkış: ${DISPOSITION[d.to] || d.to}`
    case 'assign':
      if (d.to && d.from) return `Devir: ${d.from} → ${d.to}`
      return d.to ? `${d.to} sorumlu oldu` : 'Sorumlu kaldırıldı'
    case 'move':
      if (d.swap) return `Yer değiştirdi: ${d.from || 'yataksız'} → ${d.to || 'yataksız'}`
      return d.to ? `${d.from || 'Yataksız'} → ${d.to} taşındı` : `${d.from || ''} yatağından alındı, yatak bekliyor`
    case 'item_add':
      return `${KIND[d.kind] || 'Kayıt'} istendi: ${(d.titles || []).join(', ')}`
    case 'item_done':
      return `${d.kind === 'consult' ? 'Konsültasyon değerlendirdi' : d.kind === 'task' ? 'Yapıldı' : 'Sonuçlandı'}: ${d.title}${d.result ? ` (${d.result})` : ''}`
    case 'item_cancel':
      return `İptal: ${d.title}`
    case 'item_reopen':
      return `Yeniden bekliyor: ${d.title}`
    case 'item_delete':
      return `Silindi: ${d.title}`
    case 'vitals':
      return `Vital: ${vitalsLine(d)}`
    case 'discharge':
      return `${OUTCOME[d.outcome] ? OUT_VERB[d.outcome] : 'Çıkış yapıldı'}${d.note ? ` (${d.note})` : ''}`
    case 'reopen':
      return d.bed ? `Yeniden açıldı, ${d.bed}` : 'Yeniden açıldı'
    case 'patient_delete':
      return `${d.bed || 'Bir'} kaydı silindi`
    case 'member_join':
      return `${d.name} servise katıldı${d.role === 'admin' ? ' (yönetici)' : ''}`
    case 'member_leave':
      return `${d.name} servisten ayrıldı`
    case 'member_remove':
      return `${d.name} servisten çıkarıldı`
    case 'members_reset':
      return `Yönetici olmayan ${d.count} üye çıkarıldı`
    case 'member_update':
      return `${d.name}: ${d.role === 'admin' ? 'yönetici' : 'üye'}`
    case 'workspace_create':
      return `Servis oluşturuldu: ${d.name}`
    case 'settings':
      return 'Servis ayarları değişti'
    case 'area_save':
      return d.new ? `Alan eklendi: ${d.name}` : `Alan güncellendi: ${d.name}`
    case 'area_delete':
      return `Alan silindi: ${d.name}`
    case 'bed_add':
      return `${d.count} yatak eklendi`
    case 'bed_delete':
      return `Yatak kaldırıldı: ${d.label}`
    case 'code_rotate':
      return d.which === 'admin' ? 'Yönetici kodu yenilendi' : 'Davet kodu yenilendi'
    default:
      return e.type
  }
}

export function formatCode(code) {
  const c = String(code || '')
  return c.length > 5 ? `${c.slice(0, 4)}-${c.slice(4)}` : c
}

export function joinUrl(code) {
  if (typeof window === 'undefined') return ''
  return `${window.location.origin}/devir?kod=${encodeURIComponent(code)}`
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(ta)
      return ok
    } catch {
      return false
    }
  }
}
