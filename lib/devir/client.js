// Devir — Supabase istemcisi.
// Lunosfer veritabanından AYRI proje ("devir", datijtuthverlinpmcoc, Frankfurt).
// Aşağıdaki anahtar "publishable" (tarayıcıya gömülmek üzere tasarlanmış,
// herkese açık) anahtardır. Güvenlik; tabloların RLS ile tamamen kapalı
// olmasına ve her RPC'nin üye anahtarını kontrol etmesine dayanır.
// Ortam değişkeni tanımlanırsa o kullanılır (yerel test / proje taşıma).
import { createClient } from '@supabase/supabase-js'

export const DEVIR_SUPABASE_URL =
  process.env.NEXT_PUBLIC_DEVIR_SUPABASE_URL || 'https://datijtuthverlinpmcoc.supabase.co'
export const DEVIR_SUPABASE_KEY =
  process.env.NEXT_PUBLIC_DEVIR_SUPABASE_KEY || 'sb_publishable_n9DjHBErvmPeesrQFW_CMg_NplliB_X'

let client = null

export function devirClient() {
  if (!client) {
    client = createClient(DEVIR_SUPABASE_URL, DEVIR_SUPABASE_KEY, {
      // Supabase Auth kullanılmıyor; Lunosfer oturumuyla da karışmasın.
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: 'devir-auth-kullanilmiyor',
      },
      realtime: { params: { eventsPerSecond: 5 } },
    })
  }
  return client
}

export class DevirError extends Error {
  constructor(message, { code, kind } = {}) {
    super(message)
    this.code = code
    // auth | missing | forbidden | notfound | conflict | invalid | network | server
    this.kind = kind || 'server'
  }
}

function classify(error, status) {
  const code = error?.code || ''
  const msg = String(error?.message || '')
  if (code === '28000' || error?.hint === 'devir_auth') return 'auth'
  if (code === 'PGRST202' || code === '42883') return 'missing'
  if (code === '42501') return 'forbidden'
  if (code === 'P0002') return 'notfound'
  if (code === '23505') return 'conflict'
  if (code === '22023' || code === 'P0001') return 'invalid'
  if (!status || /Failed to fetch|NetworkError|Load failed|fetch failed/i.test(msg)) return 'network'
  return 'server'
}

export async function rpc(fn, args = {}) {
  let res
  try {
    res = await devirClient().rpc(fn, args)
  } catch (e) {
    throw new DevirError('Bağlantı kurulamadı. İnternet bağlantınızı kontrol edin.', { kind: 'network' })
  }
  const { data, error, status } = res
  if (error) {
    const kind = classify(error, status)
    let message = error.message || 'Beklenmeyen bir hata oluştu.'
    if (kind === 'missing') {
      message = 'Bu işlem henüz etkin değil: veritabanı güncellemesi bekleniyor (002_devir_silme.sql).'
    } else if (kind === 'network') {
      message = 'Bağlantı kurulamadı. İnternet bağlantınızı kontrol edin.'
    }
    throw new DevirError(message, { code: error.code, kind })
  }
  return data
}
