// Devir — bu cihazdaki servis üyelikleri ve küçük tercihler (localStorage).
// Üye anahtarı bu cihazın o servisteki kimliğidir; başka yere gönderilmez.
const MEMBERSHIPS = 'devir:uyelikler:v1'
const LAST_WS = 'devir:son-servis'
const THEME = 'devir:tema'
const LAST_NAME = 'devir:son-ad'

const hasWindow = () => typeof window !== 'undefined'

function get(key) {
  if (!hasWindow()) return null
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function set(key, value) {
  if (!hasWindow()) return
  try {
    window.localStorage.setItem(key, value)
  } catch {
    /* gizli sekme vb. — yok say */
  }
}

function del(key) {
  if (!hasWindow()) return
  try {
    window.localStorage.removeItem(key)
  } catch {
    /* yok say */
  }
}

export function getMemberships() {
  try {
    const list = JSON.parse(get(MEMBERSHIPS) || '[]')
    return Array.isArray(list) ? list.filter((m) => m && m.ws && m.token) : []
  } catch {
    return []
  }
}

// m: { ws, token, name, displayName, role }
export function saveMembership(m) {
  const rest = getMemberships().filter((x) => x.ws !== m.ws)
  set(MEMBERSHIPS, JSON.stringify([{ ...m, at: Date.now() }, ...rest].slice(0, 20)))
}

export function updateMembership(ws, patch) {
  const list = getMemberships().map((x) => (x.ws === ws ? { ...x, ...patch } : x))
  set(MEMBERSHIPS, JSON.stringify(list))
}

export function removeMembership(ws) {
  set(MEMBERSHIPS, JSON.stringify(getMemberships().filter((x) => x.ws !== ws)))
  if (get(LAST_WS) === ws) del(LAST_WS)
}

export function getToken(ws) {
  return getMemberships().find((m) => m.ws === ws)?.token || null
}

export const getLastWs = () => get(LAST_WS)
export const setLastWs = (ws) => set(LAST_WS, ws)

export const getThemePref = () => get(THEME) || 'auto'
export const setThemePref = (v) => set(THEME, v)

export const getLastName = () => {
  try {
    return JSON.parse(get(LAST_NAME) || 'null') || { name: '', title: '' }
  } catch {
    return { name: '', title: '' }
  }
}
export const setLastName = (name, title) => set(LAST_NAME, JSON.stringify({ name, title }))

export function getPref(key, fallback) {
  try {
    const v = get('devir:tercih:' + key)
    return v === null ? fallback : JSON.parse(v)
  } catch {
    return fallback
  }
}
export const setPref = (key, value) => set('devir:tercih:' + key, JSON.stringify(value))
