// Devir — servis başına canlı pano deposu.
// * Pano verisi tek RPC ile (devir_board) çekilir.
// * Canlı güncelleme: "devir:<realtime_key>" yayın kanalı. Değişiklik
//   sinyalinde hasta verisi YOK, yalnızca {p: hasta_id}; sinyal gelince pano
//   yeniden çekilir. Sinyali hem veritabanı (realtime.send) hem de değişikliği
//   yapan istemci gönderir; biri çalışmazsa diğeri yeter.
// * Kanal kurulamazsa ya da hastane ağı kesik kesikse periyodik yenileme
//   ve sekmeye dönüşte yenileme devreye girer.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { devirClient, rpc } from './client'
import { getToken } from './session'

const stores = new Map()
const EMPTY = Object.freeze({ data: null, error: null, loading: true, live: 'connecting', presence: [], version: 0 })

function getStore(ws) {
  if (!stores.has(ws)) {
    stores.set(ws, {
      ws,
      data: null,
      error: null,
      loading: false,
      live: 'connecting',
      presence: [],
      version: 0,
      snapshot: EMPTY,
      listeners: new Set(),
      changeListeners: new Set(),
      channel: null,
      channelKey: null,
      timer: null,
      inflight: null,
      again: false,
      lastFetch: 0,
      pollStarted: false,
    })
  }
  return stores.get(ws)
}

function emit(s) {
  s.version += 1
  s.snapshot = {
    data: s.data,
    error: s.error,
    loading: s.loading,
    live: s.live,
    presence: s.presence,
    version: s.version,
  }
  s.listeners.forEach((l) => l())
}

export function refresh(ws) {
  const s = getStore(ws)
  const token = getToken(ws)
  if (!token) {
    s.error = { kind: 'auth', message: 'Bu cihaz bu servise katılmamış.' }
    s.loading = false
    emit(s)
    return Promise.resolve()
  }
  if (s.inflight) {
    s.again = true
    return s.inflight
  }
  if (!s.data) {
    s.loading = true
    emit(s)
  }
  s.inflight = (async () => {
    try {
      const data = await rpc('devir_board', { p_token: token })
      s.data = data
      s.error = null
      s.lastFetch = Date.now()
      ensureChannel(s)
    } catch (e) {
      s.error = { kind: e.kind || 'server', message: e.message }
      if (e.kind === 'network' && s.live !== 'offline') s.live = 'offline'
    } finally {
      s.loading = false
      s.inflight = null
      emit(s)
      if (s.again) {
        s.again = false
        refresh(ws)
      }
    }
  })()
  return s.inflight
}

export function scheduleRefresh(ws, delay = 350) {
  const s = getStore(ws)
  clearTimeout(s.timer)
  s.timer = setTimeout(() => refresh(ws), delay)
}

function notifyLocal(s, payload) {
  s.changeListeners.forEach((fn) => {
    try {
      fn(payload || {})
    } catch {
      /* dinleyici hatası panoyu düşürmesin */
    }
  })
}

function ensureChannel(s) {
  const key = s.data?.workspace?.realtime_key
  const me = s.data?.me
  if (!key || !me || s.channelKey === key) return
  const supa = devirClient()
  if (s.channel) {
    try {
      supa.removeChannel(s.channel)
    } catch {
      /* yok say */
    }
  }
  s.channelKey = key
  const ch = supa.channel('devir:' + key, {
    config: { broadcast: { self: false }, presence: { key: me.id } },
  })
  ch.on('broadcast', { event: 'change' }, (msg) => {
    scheduleRefresh(s.ws)
    notifyLocal(s, msg?.payload)
  })
  ch.on('presence', { event: 'sync' }, () => {
    const state = ch.presenceState()
    s.presence = Object.values(state)
      .map((arr) => arr && arr[0])
      .filter(Boolean)
    emit(s)
  })
  ch.subscribe((status) => {
    if (status === 'SUBSCRIBED') {
      s.live = 'live'
      ch.track({ id: me.id, name: me.display_name, title: me.title || '' }).catch(() => {})
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
      s.live = typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'polling'
    }
    emit(s)
  })
  s.channel = ch
  startPolling(s)
}

function startPolling(s) {
  if (s.pollStarted || typeof window === 'undefined') return
  s.pollStarted = true
  setInterval(() => {
    if (document.visibilityState !== 'visible') return
    const every = s.live === 'live' ? 60000 : 15000
    if (Date.now() - s.lastFetch >= every) refresh(s.ws)
  }, 5000)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - s.lastFetch > 4000) {
      refresh(s.ws)
      notifyLocal(s, { resume: true })
    }
  })
  window.addEventListener('online', () => {
    if (s.live === 'offline') s.live = s.channel ? 'polling' : 'connecting'
    refresh(s.ws)
    notifyLocal(s, { resume: true })
  })
  window.addEventListener('offline', () => {
    s.live = 'offline'
    emit(s)
  })
}

// Diğer cihazlara "değişti" sinyali (hasta verisi içermez).
function announce(ws, patientId) {
  const s = getStore(ws)
  if (s.channel && s.live === 'live') {
    s.channel.send({ type: 'broadcast', event: 'change', payload: { p: patientId || null } }).catch(() => {})
  }
}

// Yazma çağrısı: RPC → sinyal → pano ve açık hasta ekranı tazelenir.
// refreshBoard: true (hemen) | 'lazy' (4 sn içinde toplu) | false
// quiet: aynı cihazdaki açık ekranlara "yeniden yükle" deme (metin
// alanları kendi sonucunu zaten yerelde güncelliyor).
export async function mutate(ws, fn, args = {}, { patientId = null, refreshBoard = true, quiet = false } = {}) {
  const data = await rpc(fn, { p_token: getToken(ws), ...args })
  announce(ws, patientId)
  if (refreshBoard === 'lazy') scheduleRefresh(ws, 4000)
  else if (refreshBoard) refresh(ws)
  if (!quiet) notifyLocal(getStore(ws), { p: patientId, local: true })
  return data
}

export function call(ws, fn, args = {}) {
  return rpc(fn, { p_token: getToken(ws), ...args })
}

export function resetWorkspace(ws) {
  const s = stores.get(ws)
  if (!s) return
  if (s.channel) {
    try {
      devirClient().removeChannel(s.channel)
    } catch {
      /* yok say */
    }
  }
  stores.delete(ws)
}

// ------------------------------------------------------------------ hooks

export function useWorkspace(ws) {
  const s = ws ? getStore(ws) : null
  const subscribe = useCallback(
    (cb) => {
      if (!s) return () => {}
      s.listeners.add(cb)
      return () => s.listeners.delete(cb)
    },
    [s]
  )
  const getSnapshot = useCallback(() => (s ? s.snapshot : EMPTY), [s])
  const snap = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY)
  useEffect(() => {
    if (s && !s.data && !s.inflight) refresh(ws)
  }, [s, ws])
  return snap
}

export function useWorkspaceChanges(ws, handler) {
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => {
    if (!ws) return undefined
    const s = getStore(ws)
    const fn = (payload) => ref.current && ref.current(payload)
    s.changeListeners.add(fn)
    return () => s.changeListeners.delete(fn)
  }, [ws])
}

// Tek RPC'lik ekranlar (hasta dosyası, geçmiş, öğrenme notları…) için:
// ilk açılışta, değişiklik sinyalinde (filtre uyarsa) ve sekmeye dönüşte yenilenir.
export function useRemote(ws, fn, args, { enabled = true, match } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  const key = JSON.stringify(args || {})
  const timer = useRef(null)
  const load = useCallback(async () => {
    if (!ws || !enabled) return
    try {
      const data = await call(ws, fn, JSON.parse(key))
      setState({ data, error: null, loading: false })
    } catch (e) {
      setState((st) => ({ ...st, error: { kind: e.kind, message: e.message }, loading: false }))
    }
  }, [ws, fn, key, enabled])
  useEffect(() => {
    setState((st) => ({ ...st, loading: true }))
    load()
  }, [load])
  useWorkspaceChanges(ws, (payload) => {
    if (match && payload && !payload.resume && !match(payload)) return
    clearTimeout(timer.current)
    timer.current = setTimeout(load, payload?.local ? 0 : 300)
  })
  useEffect(() => () => clearTimeout(timer.current), [])
  return { ...state, reload: load, setData: (d) => setState((st) => ({ ...st, data: d })) }
}
