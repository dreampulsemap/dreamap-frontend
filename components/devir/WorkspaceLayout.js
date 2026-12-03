// Devir — servis içi sayfa düzeni: üst çubuk (servis, çevrimiçi kişiler,
// bağlantı durumu) + alt menü. Üyelik geçersizse yeniden katılma ekranı.
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ClipboardList, History, LayoutGrid, ListChecks, Settings } from 'lucide-react'
import Shell from './Shell'
import { Avatar, Button, Loading, Sheet } from './ui'
import { useWorkspace, refresh, resetWorkspace } from '@/lib/devir/store'
import { getToken, removeMembership, setLastWs } from '@/lib/devir/session'
import { fmtSince } from '@/lib/devir/format'

const LIVE_TEXT = {
  live: 'Canlı: değişiklikler anında gelir',
  polling: 'Canlı kanal kurulamadı: 15 sn’de bir yenileniyor',
  offline: 'Bağlantı yok',
  connecting: 'Bağlanıyor',
}

const TABS = [
  ['pano', '', 'Pano', LayoutGrid],
  ['ozet', '/ozet', 'Devir', ClipboardList],
  ['isler', '/isler', 'İşler', ListChecks],
  ['gecmis', '/gecmis', 'Geçmiş', History],
  ['diger', '/ayarlar', 'Diğer', Settings],
]

function NotMember({ message }) {
  const router = useRouter()
  const ws = router.query.ws
  return (
    <div className="max-w-md mx-auto px-5 py-16">
      <h1 className="text-2xl font-extrabold">Bu servise bu cihazdan girilmemiş</h1>
      <p className="dv-muted mt-2">
        {message || 'Servise katılmak için ekipten davet kodunu isteyin.'} Kodla katıldığınızda bu cihaz servise eklenir.
      </p>
      <div className="flex flex-wrap gap-2 mt-6">
        <Button
          variant="primary"
          onClick={() => {
            if (ws) {
              removeMembership(ws)
              resetWorkspace(ws)
            }
            router.replace('/devir?liste=1')
          }}
        >
          Kodla katıl
        </Button>
      </div>
    </div>
  )
}

export default function WorkspaceLayout({ ws, tab, title, back, actions, children }) {
  const [mounted, setMounted] = useState(false)
  const [hasToken, setHasToken] = useState(true)
  const [peopleOpen, setPeopleOpen] = useState(false)
  const snap = useWorkspace(mounted && hasToken ? ws : null)
  const data = snap.data

  useEffect(() => {
    setMounted(true)
    if (ws) setHasToken(!!getToken(ws))
  }, [ws])

  useEffect(() => {
    if (data?.workspace?.id) setLastWs(data.workspace.id)
  }, [data?.workspace?.id])

  const overdue = useMemo(() => {
    if (!data) return 0
    const now = Date.now()
    return (data.items || []).filter((i) => i.status === 'pending' && i.due_at && new Date(i.due_at).getTime() < now)
      .length
  }, [data])

  const online = useMemo(() => {
    const seen = new Map()
    ;(snap.presence || []).forEach((p) => p && p.id && seen.set(p.id, p))
    return [...seen.values()]
  }, [snap.presence])

  const pageTitle = title || data?.workspace?.name || 'Devir'

  if (!mounted || !ws) {
    return (
      <Shell title="Devir">
        <Loading />
      </Shell>
    )
  }
  if (!hasToken || snap.error?.kind === 'auth') {
    return (
      <Shell title="Devir">
        <NotMember message={snap.error?.kind === 'auth' ? snap.error.message : null} />
      </Shell>
    )
  }

  const meId = data?.me?.id
  return (
    <Shell title={pageTitle}>
      <header className="dv-top">
        <div className="dv-top-row">
          {back && (
            <Link href={back} className="dv-icon-btn" aria-label="Geri" title="Geri">
              <ArrowLeft size={22} aria-hidden="true" />
            </Link>
          )}
          <div className="min-w-0 flex-1">
            <div className="font-extrabold text-[17px] leading-tight truncate">{pageTitle}</div>
            {title && data?.workspace?.name && (
              <div className="text-[13px] dv-muted truncate leading-tight">{data.workspace.name}</div>
            )}
          </div>
          {actions}
          <button
            type="button"
            className="flex items-center gap-2 pl-2 pr-1 min-h-[44px] bg-transparent border-0 cursor-pointer"
            onClick={() => setPeopleOpen(true)}
            aria-label={`${LIVE_TEXT[snap.live]}. Şu an açık: ${online.length} kişi`}
            title={LIVE_TEXT[snap.live]}
          >
            <span className="dv-avs" aria-hidden="true">
              {online.slice(0, 3).map((p) => (
                <Avatar key={p.id} name={p.name} me={p.id === meId} />
              ))}
            </span>
            {online.length > 3 && <span className="text-[13px] font-extrabold">+{online.length - 3}</span>}
            <span className="dv-live" data-s={snap.live} aria-hidden="true" />
          </button>
        </div>
        {snap.live === 'offline' && (
          <div className="px-3 py-2 text-[14px] font-bold" style={{ background: 'var(--dv-critical-bg)', color: 'var(--dv-critical)' }}>
            Bağlantı yok. Son yüklenen bilgiler görünüyor; değişiklikler bağlantı gelince yapılabilir.
          </div>
        )}
      </header>

      <main className="dv-main">
        {!data && snap.loading && <Loading />}
        {!data && snap.error && (
          <div className="dv-card p-4 mt-4" role="alert">
            <p className="font-bold">{snap.error.message}</p>
            <Button size="sm" className="mt-3" onClick={() => refresh(ws)}>
              Tekrar dene
            </Button>
          </div>
        )}
        {data && (typeof children === 'function' ? children(snap) : children)}
      </main>

      <nav className="dv-nav" aria-label="Servis menüsü">
        {TABS.map(([key, path, label, Icon]) => (
          <Link key={key} href={`/devir/${ws}${path}`} aria-current={tab === key ? 'page' : undefined}>
            <Icon size={22} aria-hidden="true" />
            <span>{label}</span>
            {key === 'isler' && overdue > 0 && (
              <span className="dv-badge" aria-label={`${overdue} gecikmiş iş`}>
                {overdue}
              </span>
            )}
          </Link>
        ))}
      </nav>

      <Sheet open={peopleOpen} onClose={() => setPeopleOpen(false)} title="Ekip">
        <p className="flex items-center gap-2 text-[15px] font-bold mb-3">
          <span className="dv-live" data-s={snap.live} aria-hidden="true" />
          {LIVE_TEXT[snap.live]}
        </p>
        <ul>
          {(data?.members || []).map((m) => {
            const isOn = online.some((o) => o.id === m.id)
            return (
              <li key={m.id} className="flex items-center gap-3 py-2" style={{ borderTop: '1px solid var(--dv-line)' }}>
                <Avatar name={m.display_name} me={m.id === meId} />
                <div className="min-w-0 flex-1">
                  <div className="font-bold truncate">
                    {m.display_name}
                    {m.title ? <span className="dv-muted font-normal"> {m.title}</span> : null}
                  </div>
                  <div className="text-[13px] dv-muted">
                    {isOn ? 'Şu an açık' : `Son görülme ${fmtSince(m.last_seen_at)}`}
                    {m.role === 'admin' ? ', yönetici' : ''}
                  </div>
                </div>
                {isOn && <span className="dv-live" data-s="live" aria-hidden="true" />}
              </li>
            )
          })}
        </ul>
      </Sheet>
    </Shell>
  )
}

export function useWsParam() {
  const router = useRouter()
  return router.isReady ? String(router.query.ws || '') : null
}
