// Devir — giriş: servislerim, kodla katıl, yeni servis kur.
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useEffect, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import Shell, { useToast } from '@/components/devir/Shell'
import { Button, Chip, Field, IconButton, Loading, Sheet, ZoneDot } from '@/components/devir/ui'
import { rpc } from '@/lib/devir/client'
import {
  getLastName,
  getLastWs,
  getMemberships,
  removeMembership,
  saveMembership,
  setLastName,
  setLastWs,
} from '@/lib/devir/session'
import { DEFAULT_AREAS, TITLE_CHIPS } from '@/lib/devir/constants'
import { AREA_COLORS, copyText, formatCode, joinUrl } from '@/lib/devir/format'

const cleanCode = (v) =>
  String(v || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10)

function NameFields({ name, title, onName, onTitle }) {
  return (
    <>
      <Field label="Adınız (ekibin göreceği)">
        <input
          className="dv-input"
          value={name}
          maxLength={40}
          autoComplete="nickname"
          placeholder="Örn. Els"
          onChange={(e) => onName(e.target.value)}
        />
      </Field>
      <Field label="Unvan">
        <div className="dv-chips">
          {TITLE_CHIPS.map((t) => (
            <Chip key={t} pressed={title === t} onClick={() => onTitle(title === t ? '' : t)}>
              {t}
            </Chip>
          ))}
        </div>
      </Field>
    </>
  )
}

function Home() {
  const router = useRouter()
  const toast = useToast()
  const [list, setList] = useState(null)
  const [code, setCode] = useState('')
  const [who, setWho] = useState({ name: '', title: '' })
  const [joinErr, setJoinErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [created, setCreated] = useState(null)
  const codeRef = useRef(null)

  useEffect(() => {
    if (!router.isReady) return
    const local = getMemberships()
    const last = getLastWs()
    const kod = router.query.kod ? cleanCode(router.query.kod) : ''
    if (kod) setCode(kod)
    setWho(getLastName())
    if (!router.query.liste && !kod && last && local.some((m) => m.ws === last)) {
      router.replace(`/devir/${last}`)
      return
    }
    if (!local.length) {
      setList([])
      return
    }
    rpc('devir_my_workspaces', { p_tokens: local.map((m) => m.token) })
      .then((rows) => {
        const valid = new Set((rows || []).map((r) => r.token))
        local.filter((m) => !valid.has(m.token)).forEach((m) => removeMembership(m.ws))
        setList(rows || [])
      })
      .catch(() => {
        // Çevrimdışı: yerel listeyi göster
        setList(local.map((m) => ({ workspace_id: m.ws, name: m.name, display_name: m.displayName, role: m.role, token: m.token })))
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady])

  async function join(e) {
    e.preventDefault()
    setJoinErr(null)
    if (cleanCode(code).length < 6) return setJoinErr('Kodu eksiksiz yazın.')
    if (!who.name.trim()) return setJoinErr('Adınızı yazın.')
    setBusy(true)
    try {
      const r = await rpc('devir_join', { p_code: code, p_display_name: who.name.trim(), p_title: who.title || null })
      if (!r?.ok) {
        setJoinErr(r?.error || 'Katılınamadı.')
        return
      }
      saveMembership({ ws: r.workspace_id, token: r.token, name: r.name, displayName: r.display_name, role: r.role })
      setLastName(who.name.trim(), who.title)
      setLastWs(r.workspace_id)
      router.push(`/devir/${r.workspace_id}`)
    } catch (err) {
      setJoinErr(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (list === null) return <Loading />

  const pretty = code.length > 4 ? `${code.slice(0, 4)}-${code.slice(4)}` : code

  return (
    <div className="max-w-xl mx-auto px-4 pt-8 pb-16">
      <header>
        <h1 className="text-[44px] font-extrabold leading-none tracking-tight">Devir</h1>
        <p className="text-[17px] mt-2" style={{ color: 'var(--dv-ink-2)' }}>
          Acil ve servis ekipleri için ortak hasta takip ve devir-teslim panosu. Kim hangi yatakta, ne yapıldı, ne bekleniyor:
          herkesin telefonunda aynı anda.
        </p>
      </header>

      {list.length > 0 && (
        <section className="mt-8">
          <h2 className="dv-h2 mb-2">Servislerim</h2>
          <ul className="grid gap-2">
            {list.map((w) => (
              <li key={w.workspace_id}>
                <Link
                  href={`/devir/${w.workspace_id}`}
                  className="dv-card flex items-center gap-3 p-4"
                  style={{ textDecoration: 'none', color: 'var(--dv-ink)' }}
                  onClick={() => setLastWs(w.workspace_id)}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-extrabold text-[18px] truncate">{w.name}</span>
                    <span className="block text-[14px] dv-muted">
                      {w.display_name}
                      {w.role === 'admin' ? ', yönetici' : ''}
                    </span>
                  </span>
                  {w.bed_count !== undefined && (
                    <span className="text-right">
                      <span className="block text-[20px] font-extrabold leading-none">
                        {w.active_count}/{w.bed_count}
                      </span>
                      <span className="text-[12px] dv-muted font-bold">dolu</span>
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <h2 className="dv-h2">Servise katıl</h2>
        <p className="dv-muted mt-1">Ekipten 8 haneli davet kodunu isteyin.</p>
        <form className="dv-card p-4 mt-3" onSubmit={join}>
          <Field label="Davet kodu">
            <input
              ref={codeRef}
              className="dv-input dv-code-input"
              value={pretty}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck="false"
              inputMode="text"
              placeholder="ABCD-2345"
              aria-label="Davet kodu"
              onChange={(e) => setCode(cleanCode(e.target.value))}
            />
          </Field>
          <NameFields
            name={who.name}
            title={who.title}
            onName={(name) => setWho((w) => ({ ...w, name }))}
            onTitle={(title) => setWho((w) => ({ ...w, title }))}
          />
          {joinErr && (
            <p className="dv-warn mb-3" role="alert">
              {joinErr}
            </p>
          )}
          <Button type="submit" variant="primary" block disabled={busy}>
            Servise katıl
          </Button>
        </form>
      </section>

      <section className="mt-8">
        <h2 className="dv-h2">Yeni servis kur</h2>
        <p className="dv-muted mt-1">
          Alanları ve yatak sayılarını siz belirlersiniz; sonra kodla ekibi davet edersiniz. Kuran kişi yönetici olur.
        </p>
        {!createOpen ? (
          <Button className="mt-3" icon={Plus} onClick={() => setCreateOpen(true)}>
            Servis kur
          </Button>
        ) : (
          <CreateForm
            who={who}
            setWho={setWho}
            onCreated={(r) => {
              saveMembership({ ws: r.workspace_id, token: r.token, name: r.name, displayName: r.display_name, role: r.role })
              setLastName(who.name.trim(), who.title)
              setLastWs(r.workspace_id)
              setCreated(r)
            }}
          />
        )}
      </section>

      <section className="mt-10 text-[15px]" style={{ color: 'var(--dv-ink-2)' }}>
        <h2 className="dv-h3 mb-2">Kişisel veri</h2>
        <ul className="grid gap-2 list-disc pl-5">
          <li>Ad-soyad, TC kimlik ya da protokol numarası alanı yoktur; baş harf, yaş ve cinsiyet kullanılır.</li>
          <li>Çıkışı verilen kayıtlar servisin seçtiği sürede (varsayılan 7 gün) kalıcı olarak silinir.</li>
          <li>Kayıtlara yalnızca kodu bilenler erişir; yönetici kodu yenileyip üyeleri çıkarabilir.</li>
          <li>Bu pano ekip içi takip aracıdır; resmi hasta kaydının (HBYS) yerine geçmez.</li>
        </ul>
      </section>

      <Sheet open={!!created} onClose={() => router.push(`/devir/${created.workspace_id}`)} title="Servis kuruldu">
        {created && (
          <>
            <p className="dv-label">Davet kodu: ekiple paylaşın</p>
            <p className="text-[34px] font-extrabold tracking-[0.14em]">{formatCode(created.invite_code)}</p>
            <Button
              size="sm"
              className="mt-1"
              onClick={async () => toast((await copyText(joinUrl(created.invite_code))) ? 'Katılma bağlantısı kopyalandı' : 'Kopyalanamadı')}
            >
              Katılma bağlantısını kopyala
            </Button>
            <p className="dv-label mt-5">Yönetici kodu: kimseyle paylaşmayın, bir yere not edin</p>
            <p className="text-[26px] font-extrabold tracking-[0.12em]">{formatCode(created.admin_code)}</p>
            <p className="dv-help">
              Telefonunuz değişirse ya da tarayıcı verisi silinirse bu kodla yönetici olarak geri girersiniz. Diğer sekmesinden
              her zaman görebilirsiniz.
            </p>
            <Button variant="primary" block className="mt-5" onClick={() => router.push(`/devir/${created.workspace_id}`)}>
              Panoya git
            </Button>
          </>
        )}
      </Sheet>
    </div>
  )
}

function CreateForm({ who, setWho, onCreated }) {
  const [name, setName] = useState('')
  const [areas, setAreas] = useState(DEFAULT_AREAS.map((a) => ({ ...a, beds: String(a.beds) })))
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const setArea = (i, patch) => setAreas((list) => list.map((a, j) => (j === i ? { ...a, ...patch } : a)))
  const total = areas.reduce((n, a) => n + (parseInt(a.beds || '0', 10) || 0), 0)

  async function create(e) {
    e.preventDefault()
    setErr(null)
    if (!name.trim()) return setErr('Servis adını yazın.')
    if (!who.name.trim()) return setErr('Adınızı yazın.')
    if (total > 300) return setErr('Toplam yatak sayısı 300’ü geçemez.')
    setBusy(true)
    try {
      const r = await rpc('devir_create_workspace', {
        p_name: name.trim(),
        p_display_name: who.name.trim(),
        p_title: who.title || null,
        p_areas: areas
          .filter((a) => a.name.trim())
          .map((a) => ({ name: a.name.trim(), color: a.color, beds: parseInt(a.beds || '0', 10) || 0, prefix: a.prefix.trim() })),
      })
      onCreated(r)
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="dv-card p-4 mt-3" onSubmit={create}>
      <Field label="Servis adı">
        <input className="dv-input" value={name} maxLength={80} placeholder="Örn. SBÜ Acil, İntern ekibi" onChange={(e) => setName(e.target.value)} />
      </Field>
      <NameFields
        name={who.name}
        title={who.title}
        onName={(n) => setWho((w) => ({ ...w, name: n }))}
        onTitle={(t) => setWho((w) => ({ ...w, title: t }))}
      />
      <span className="dv-label">Alanlar ve yataklar</span>
      <ul className="grid gap-2">
        {areas.map((a, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2 p-2 rounded-lg" style={{ background: 'var(--dv-surface-2)' }}>
            <ZoneDot color={a.color} />
            <input className="dv-input flex-1" style={{ minWidth: 140 }} aria-label="Alan adı" value={a.name} maxLength={40} onChange={(e) => setArea(i, { name: e.target.value })} />
            <select className="dv-input" style={{ width: 110 }} aria-label="Renk" value={a.color} onChange={(e) => setArea(i, { color: e.target.value })}>
              {AREA_COLORS.map(([c, t]) => (
                <option key={c} value={c}>
                  {t}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1 text-[14px] font-bold dv-muted">
              <input
                className="dv-input text-center"
                style={{ width: 64 }}
                inputMode="numeric"
                value={a.beds}
                onChange={(e) => setArea(i, { beds: e.target.value.replace(/\D/g, '').slice(0, 2) })}
              />
              yatak
            </label>
            <label className="flex items-center gap-1 text-[14px] font-bold dv-muted">
              ön ek
              <input className="dv-input text-center" style={{ width: 56 }} value={a.prefix} maxLength={10} onChange={(e) => setArea(i, { prefix: e.target.value })} />
            </label>
            <IconButton label={`${a.name || 'Alanı'} kaldır`} icon={Trash2} size={18} onClick={() => setAreas((l) => l.filter((_, j) => j !== i))} />
          </li>
        ))}
      </ul>
      <Button
        size="sm"
        className="mt-2"
        icon={Plus}
        onClick={() => setAreas((l) => [...l, { name: '', color: 'green', beds: '6', prefix: '' }])}
      >
        Alan ekle
      </Button>
      <p className="dv-help">
        Toplam {total} yatak. Yatak adları ön ek + numara olur (S1, S2…). Koridor ya da sedye gibi geçici yerleri sonradan ekleyebilirsiniz.
      </p>
      {err && (
        <p className="dv-warn mt-2" role="alert">
          {err}
        </p>
      )}
      <Button type="submit" variant="primary" block className="mt-3" disabled={busy}>
        Servisi kur
      </Button>
    </form>
  )
}

export default function DevirIndex() {
  return (
    <Shell title="Devir">
      <Home />
    </Shell>
  )
}
