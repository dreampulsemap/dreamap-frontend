// Devir — "Diğer": davet (kod, bağlantı, QR), görünüm, profil, yönetim.
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, KeyRound, Lightbulb, LogOut, Plus, RefreshCw, Share2, Trash2 } from 'lucide-react'
import WorkspaceLayout, { useWsParam } from '@/components/devir/WorkspaceLayout'
import { applyTheme, useToast } from '@/components/devir/Shell'
import { Button, Chip, ErrorBox, Field, IconButton, Loading, Seg, Sheet, ZoneDot } from '@/components/devir/ui'
import QrCode from '@/components/devir/QrCode'
import { call, mutate, resetWorkspace, useRemote } from '@/lib/devir/store'
import { getThemePref, removeMembership, setThemePref, updateMembership } from '@/lib/devir/session'
import { RETENTION_OPTIONS, TITLE_CHIPS } from '@/lib/devir/constants'
import { AREA_COLORS, copyText, fmtSince, formatCode, joinUrl } from '@/lib/devir/format'

function Invite({ code, name }) {
  const toast = useToast()
  const [showQr, setShowQr] = useState(false)
  const url = joinUrl(code)
  return (
    <section className="dv-card p-4">
      <h2 className="dv-h2">Ekibi davet et</h2>
      <p className="dv-help mt-1">Kodu bilen herkes servise girip düzenleyebilir. Yalnızca ekiple paylaşın.</p>
      <p className="text-[34px] font-extrabold tracking-[0.14em] mt-3" aria-label={`Davet kodu ${code.split('').join(' ')}`}>
        {formatCode(code)}
      </p>
      <div className="flex flex-wrap gap-2 mt-3">
        <Button
          size="sm"
          icon={Copy}
          onClick={async () => toast((await copyText(url)) ? 'Bağlantı kopyalandı' : 'Kopyalanamadı')}
        >
          Bağlantıyı kopyala
        </Button>
        {typeof navigator !== 'undefined' && navigator.share && (
          <Button
            size="sm"
            icon={Share2}
            onClick={() =>
              navigator.share({ title: `Devir: ${name}`, text: `${name} hasta takip panosuna katıl. Kod: ${formatCode(code)}`, url }).catch(() => {})
            }
          >
            Paylaş
          </Button>
        )}
        <Button size="sm" onClick={() => setShowQr((s) => !s)}>
          {showQr ? 'QR kodu gizle' : 'QR kodu göster'}
        </Button>
      </div>
      {showQr && (
        <div className="mt-4 flex flex-col items-center gap-2">
          <QrCode text={url} />
          <p className="dv-help text-center">Telefon kamerasıyla okutun; bağlantı katılma ekranını kodla açar.</p>
        </div>
      )}
    </section>
  )
}

// ------------------------------------------------------------ profil
function Profile({ ws, me }) {
  const toast = useToast()
  const [name, setName] = useState(me.display_name)
  const [title, setTitle] = useState(me.title || '')
  const dirty = name.trim() !== me.display_name || (title.trim() || null) !== (me.title || null)
  return (
    <section className="dv-card p-4 mt-3">
      <h2 className="dv-h2 mb-3">Bu cihazdaki adınız</h2>
      <Field label="Ad">
        <input className="dv-input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Unvan">
        <input className="dv-input" value={title} maxLength={30} onChange={(e) => setTitle(e.target.value)} />
        <div className="dv-chips mt-2">
          {TITLE_CHIPS.map((t) => (
            <Chip key={t} pressed={title === t} onClick={() => setTitle(t)}>
              {t}
            </Chip>
          ))}
        </div>
      </Field>
      <Button
        variant="primary"
        disabled={!dirty || !name.trim()}
        onClick={async () => {
          try {
            await mutate(ws, 'devir_update_me', { p_display_name: name.trim(), p_title: title.trim() || null })
            updateMembership(ws, { displayName: name.trim() })
            toast('Kaydedildi')
          } catch (e) {
            toast(e.message, { tone: 'error' })
          }
        }}
      >
        Kaydet
      </Button>
    </section>
  )
}

// ------------------------------------------------------------ yönetim
function AreaEditor({ ws, area, beds, first, last, onMove }) {
  const toast = useToast()
  const [name, setName] = useState(area.name)
  const [add, setAdd] = useState({ count: '', prefix: '', start: '' })
  const [bedSheet, setBedSheet] = useState(null)
  useEffect(() => setName(area.name), [area.name])

  const nextNumber = () => {
    const nums = beds.map((b) => parseInt(String(b.label).replace(/\D/g, ''), 10)).filter(Number.isFinite)
    return nums.length ? Math.max(...nums) + 1 : 1
  }
  const guessPrefix = () => {
    const first = beds[0]?.label || ''
    const m = first.match(/^(\D*)\d+$/)
    return m ? m[1] : ''
  }

  async function save(patch, msg) {
    try {
      await mutate(ws, 'devir_save_area', { p_area: { id: area.id, ...patch } })
      if (msg) toast(msg)
    } catch (e) {
      toast(e.message, { tone: 'error' })
    }
  }

  async function addBeds() {
    const count = Math.min(Math.max(parseInt(add.count || '1', 10) || 1, 1), 80)
    const prefix = add.prefix !== '' ? add.prefix : guessPrefix()
    const start = parseInt(add.start || String(nextNumber()), 10) || 1
    const labels = Array.from({ length: count }, (_, i) => `${prefix}${start + i}`)
    try {
      await mutate(ws, 'devir_add_beds', { p_area_id: area.id, p_labels: labels })
      setAdd({ count: '', prefix: '', start: '' })
      toast(`${count} yatak eklendi`)
    } catch (e) {
      toast(e.message, { tone: 'error' })
    }
  }

  return (
    <div className="py-3" style={{ borderTop: '1px solid var(--dv-line)' }}>
      <div className="flex items-center gap-2">
        <ZoneDot color={area.color} />
        <input
          className="dv-input flex-1"
          aria-label="Alan adı"
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name.trim() !== area.name && save({ name: name.trim() }, 'Alan adı kaydedildi')}
        />
        <IconButton label="Yukarı taşı" icon={ArrowUp} size={18} disabled={first} onClick={() => onMove(-1)} />
        <IconButton label="Aşağı taşı" icon={ArrowDown} size={18} disabled={last} onClick={() => onMove(1)} />
      </div>
      <div className="dv-chips mt-2" role="group" aria-label="Alan rengi">
        {AREA_COLORS.map(([c, label]) => (
          <button
            key={c}
            type="button"
            aria-label={label}
            aria-pressed={area.color === c ? 'true' : 'false'}
            onClick={() => area.color !== c && save({ color: c })}
            className="rounded-full"
            style={{
              width: 30,
              height: 30,
              background: `var(--dv-zone-${c})`,
              border: area.color === c ? '3px solid var(--dv-ink)' : '2px solid var(--dv-surface)',
              boxShadow: '0 0 0 1px var(--dv-line-strong)',
              cursor: 'pointer',
            }}
          />
        ))}
      </div>
      <p className="dv-label mt-3">Yataklar ({beds.length}) — düzenlemek için dokunun</p>
      <div className="dv-chips">
        {beds.map((b) => (
          <button key={b.id} type="button" className="dv-chip" onClick={() => setBedSheet(b)}>
            {b.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2 mt-3">
        <Field label="Kaç yatak" className="mb-0">
          <input className="dv-input" style={{ width: 80 }} inputMode="numeric" placeholder="1" value={add.count} onChange={(e) => setAdd({ ...add, count: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <Field label="Ön ek" className="mb-0">
          <input className="dv-input" style={{ width: 80 }} placeholder={guessPrefix() || 'yok'} value={add.prefix} maxLength={10} onChange={(e) => setAdd({ ...add, prefix: e.target.value })} />
        </Field>
        <Field label="İlk numara" className="mb-0">
          <input className="dv-input" style={{ width: 90 }} inputMode="numeric" placeholder={String(nextNumber())} value={add.start} onChange={(e) => setAdd({ ...add, start: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <Button icon={Plus} onClick={addBeds}>
          Yatak ekle
        </Button>
      </div>
      <Button
        size="sm"
        variant="ghost"
        icon={Trash2}
        className="mt-2"
        onClick={async () => {
          if (!window.confirm(`${area.name} ve yatakları silinsin mi? Yatak geçmişi de silinir.`)) return
          try {
            await mutate(ws, 'devir_delete_area', { p_area_id: area.id })
            toast('Alan silindi')
          } catch (e) {
            toast(e.message, { tone: 'error' })
          }
        }}
      >
        Alanı sil
      </Button>
      <BedSheet ws={ws} bed={bedSheet} onClose={() => setBedSheet(null)} />
    </div>
  )
}

function BedSheet({ ws, bed, onClose }) {
  const toast = useToast()
  const [label, setLabel] = useState('')
  useEffect(() => setLabel(bed?.label || ''), [bed])
  if (!bed) return null
  return (
    <Sheet
      open={!!bed}
      onClose={onClose}
      title={`Yatak ${bed.label}`}
      footer={
        <>
          <Button
            variant="danger"
            icon={Trash2}
            onClick={async () => {
              if (!window.confirm(`${bed.label} kaldırılsın mı? Geçmiş kayıtları korunur.`)) return
              try {
                await mutate(ws, 'devir_delete_bed', { p_bed_id: bed.id })
                onClose()
                toast('Yatak kaldırıldı')
              } catch (e) {
                toast(e.message, { tone: 'error' })
              }
            }}
          >
            Kaldır
          </Button>
          <Button
            variant="primary"
            className="flex-1"
            disabled={!label.trim() || label.trim() === bed.label}
            onClick={async () => {
              try {
                await mutate(ws, 'devir_save_bed', { p_bed: { id: bed.id, label: label.trim() } })
                onClose()
                toast('Yatak adı kaydedildi')
              } catch (e) {
                toast(e.message, { tone: 'error' })
              }
            }}
          >
            Kaydet
          </Button>
        </>
      }
    >
      <Field label="Yatak adı" help="Örn. S5, K12, Koridor 2, Sedye 3">
        <input className="dv-input" value={label} maxLength={20} onChange={(e) => setLabel(e.target.value)} />
      </Field>
    </Sheet>
  )
}

function Admin({ ws, board }) {
  const toast = useToast()
  const router = useRouter()
  const admin = useRemote(ws, 'devir_admin', {}, { match: (pl) => !pl.p })
  const [wsName, setWsName] = useState(board.workspace.name)
  const [newArea, setNewArea] = useState({ name: '', color: 'green', count: '6', prefix: '' })
  const [showAdmin, setShowAdmin] = useState(false)
  const [confirmName, setConfirmName] = useState('')
  useEffect(() => setWsName(board.workspace.name), [board.workspace.name])
  const areas = [...board.areas].sort((a, b) => a.sort_order - b.sort_order)

  async function moveArea(index, dir) {
    const ids = areas.map((a) => a.id)
    const j = index + dir
    ;[ids[index], ids[j]] = [ids[j], ids[index]]
    try {
      await mutate(ws, 'devir_reorder', { p_kind: 'areas', p_ids: ids })
    } catch (e) {
      toast(e.message, { tone: 'error' })
    }
  }

  async function createArea() {
    const name = newArea.name.trim()
    if (!name) return
    try {
      const a = await mutate(ws, 'devir_save_area', { p_area: { name, color: newArea.color } })
      const count = Math.min(parseInt(newArea.count || '0', 10) || 0, 80)
      if (count > 0) {
        const labels = Array.from({ length: count }, (_, i) => `${newArea.prefix}${i + 1}`)
        await mutate(ws, 'devir_add_beds', { p_area_id: a.id, p_labels: labels })
      }
      setNewArea({ name: '', color: 'green', count: '6', prefix: '' })
      toast(`${name} eklendi`)
    } catch (e) {
      toast(e.message, { tone: 'error' })
    }
  }

  async function rotate(which) {
    const msg =
      which === 'invite'
        ? 'Davet kodu yenilensin mi? Eski kodla artık kimse katılamaz; içerideki üyeler etkilenmez.'
        : 'Yönetici kodu yenilensin mi? Eski yönetici kodu geçersiz olur.'
    if (!window.confirm(msg)) return
    try {
      await mutate(ws, 'devir_rotate_code', { p_which: which })
      admin.reload()
      toast('Kod yenilendi')
    } catch (e) {
      toast(e.message, { tone: 'error' })
    }
  }

  const members = admin.data?.members || []
  return (
    <section className="mt-6">
      <h2 className="text-[22px] font-extrabold">Yönetim</h2>

      <div className="dv-card p-4 mt-3">
        <Field label="Servis adı">
          <div className="flex gap-2">
            <input className="dv-input" value={wsName} maxLength={80} onChange={(e) => setWsName(e.target.value)} />
            <Button
              disabled={!wsName.trim() || wsName.trim() === board.workspace.name}
              onClick={async () => {
                try {
                  await mutate(ws, 'devir_update_workspace', { p_patch: { name: wsName.trim() } })
                  updateMembership(ws, { name: wsName.trim() })
                  toast('Servis adı kaydedildi')
                } catch (e) {
                  toast(e.message, { tone: 'error' })
                }
              }}
            >
              Kaydet
            </Button>
          </div>
        </Field>
        <Field label="Çıkışı verilen kayıtları sakla" help="Süre dolunca kayıt, işleri, vitalleri ve notları kalıcı olarak silinir. Kısa tutmak KVKK açısından daha güvenli.">
          <select
            className="dv-input"
            value={board.workspace.retention_hours}
            onChange={async (e) => {
              try {
                await mutate(ws, 'devir_update_workspace', { p_patch: { retention_hours: Number(e.target.value) } })
                toast('Saklama süresi kaydedildi')
              } catch (err) {
                toast(err.message, { tone: 'error' })
              }
            }}
          >
            {RETENTION_OPTIONS.map(([h, t]) => (
              <option key={h} value={h}>
                {t}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="dv-card p-4 mt-3">
        <h3 className="dv-h2">Alanlar ve yataklar</h3>
        {areas.map((a, i) => (
          <AreaEditor
            key={a.id}
            ws={ws}
            area={a}
            beds={board.beds.filter((b) => b.area_id === a.id).sort((x, y) => x.sort_order - y.sort_order)}
            first={i === 0}
            last={i === areas.length - 1}
            onMove={(dir) => moveArea(i, dir)}
          />
        ))}
        <div className="pt-3" style={{ borderTop: '1px solid var(--dv-line)' }}>
          <p className="dv-label">Yeni alan</p>
          <div className="flex flex-wrap items-end gap-2">
            <input
              className="dv-input"
              style={{ maxWidth: 220 }}
              placeholder="Örn. Yeşil Alan, Resüsitasyon, Müşahede"
              value={newArea.name}
              maxLength={40}
              onChange={(e) => setNewArea({ ...newArea, name: e.target.value })}
            />
            <select className="dv-input" style={{ width: 120 }} value={newArea.color} onChange={(e) => setNewArea({ ...newArea, color: e.target.value })} aria-label="Renk">
              {AREA_COLORS.map(([c, t]) => (
                <option key={c} value={c}>
                  {t}
                </option>
              ))}
            </select>
            <input className="dv-input" style={{ width: 80 }} inputMode="numeric" aria-label="Yatak sayısı" value={newArea.count} onChange={(e) => setNewArea({ ...newArea, count: e.target.value.replace(/\D/g, '') })} />
            <input className="dv-input" style={{ width: 80 }} aria-label="Yatak ön eki" placeholder="Ön ek" value={newArea.prefix} maxLength={10} onChange={(e) => setNewArea({ ...newArea, prefix: e.target.value })} />
            <Button variant="primary" icon={Plus} disabled={!newArea.name.trim()} onClick={createArea}>
              Alanı ekle
            </Button>
          </div>
        </div>
      </div>

      <div className="dv-card p-4 mt-3">
        <h3 className="dv-h2">Üyeler</h3>
        {admin.loading && !admin.data && <Loading />}
        {admin.error && <ErrorBox error={admin.error} onRetry={admin.reload} />}
        <ul className="mt-2">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-2 py-2" style={{ borderTop: '1px solid var(--dv-line)' }}>
              <div className="min-w-0 flex-1">
                <p className="font-bold truncate">
                  {m.display_name}
                  {m.id === board.me.id ? ' (siz)' : ''}
                  {m.title ? <span className="dv-muted font-normal"> {m.title}</span> : null}
                </p>
                <p className="text-[13px] dv-muted">
                  {m.role === 'admin' ? 'Yönetici' : 'Üye'}, son görülme {fmtSince(m.last_seen_at)}
                </p>
              </div>
              <Button
                size="sm"
                onClick={async () => {
                  try {
                    await mutate(ws, 'devir_set_member', { p_member_id: m.id, p_patch: { role: m.role === 'admin' ? 'member' : 'admin' } })
                    admin.reload()
                  } catch (e) {
                    toast(e.message, { tone: 'error' })
                  }
                }}
              >
                {m.role === 'admin' ? 'Üye yap' : 'Yönetici yap'}
              </Button>
              {m.id !== board.me.id && (
                <IconButton
                  label={`${m.display_name} adlı üyeyi çıkar`}
                  icon={Trash2}
                  size={18}
                  onClick={async () => {
                    if (!window.confirm(`${m.display_name} servisten çıkarılsın mı? O cihaz artık panoyu göremez.`)) return
                    try {
                      await mutate(ws, 'devir_remove_member', { p_member_id: m.id })
                      admin.reload()
                    } catch (e) {
                      toast(e.message, { tone: 'error' })
                    }
                  }}
                />
              )}
            </li>
          ))}
        </ul>
        <Button
          size="sm"
          className="mt-3"
          onClick={async () => {
            if (!window.confirm('Rotasyon bitti mi? Yönetici olmayan tüm üyeler çıkarılır. Yeni ekip davet koduyla tekrar katılır.')) return
            try {
              const r = await mutate(ws, 'devir_remove_all_members', {})
              admin.reload()
              toast(`${r?.count || 0} üye çıkarıldı`)
            } catch (e) {
              toast(e.message, { tone: 'error' })
            }
          }}
        >
          Rotasyon değişimi: yönetici olmayanları çıkar
        </Button>
        <p className="dv-help">45 gündür açmayan üyeler kendiliğinden çıkarılır.</p>
      </div>

      <div className="dv-card p-4 mt-3">
        <h3 className="dv-h2">Kodlar</h3>
        {admin.data && (
          <>
            <div className="flex items-center gap-2 mt-3">
              <div className="flex-1">
                <p className="dv-label">Davet kodu</p>
                <p className="text-[22px] font-extrabold tracking-[0.12em]">{formatCode(admin.data.invite_code)}</p>
              </div>
              <Button size="sm" icon={RefreshCw} onClick={() => rotate('invite')}>
                Yenile
              </Button>
            </div>
            <div className="flex items-center gap-2 mt-3">
              <div className="flex-1">
                <p className="dv-label">Yönetici kodu (bu kodla katılan yönetici olur)</p>
                <p className="text-[22px] font-extrabold tracking-[0.12em]">
                  {showAdmin ? formatCode(admin.data.admin_code) : '•••• ••••••'}
                </p>
              </div>
              <IconButton
                label={showAdmin ? 'Yönetici kodunu gizle' : 'Yönetici kodunu göster'}
                icon={showAdmin ? EyeOff : Eye}
                onClick={() => setShowAdmin((s) => !s)}
              />
              <Button size="sm" icon={KeyRound} onClick={() => rotate('admin')}>
                Yenile
              </Button>
            </div>
          </>
        )}
      </div>

      <div className="dv-card p-4 mt-3" style={{ borderColor: 'var(--dv-critical)' }}>
        <h3 className="dv-h2" style={{ color: 'var(--dv-critical)' }}>
          Servisi sil
        </h3>
        <p className="dv-help">Tüm alanlar, yataklar, hasta kayıtları, öğrenme notları ve üyelikler kalıcı olarak silinir.</p>
        <Field label={`Onay için “${board.workspace.name}” yazın`} className="mt-2">
          <input className="dv-input" value={confirmName} onChange={(e) => setConfirmName(e.target.value)} />
        </Field>
        <Button
          variant="danger"
          icon={Trash2}
          disabled={confirmName.trim() !== board.workspace.name}
          onClick={async () => {
            try {
              await call(ws, 'devir_delete_workspace', { p_confirm: confirmName.trim() })
              removeMembership(ws)
              resetWorkspace(ws)
              router.replace('/devir?liste=1')
            } catch (e) {
              toast(e.message, { tone: 'error' })
            }
          }}
        >
          Servisi kalıcı olarak sil
        </Button>
      </div>
    </section>
  )
}

function More({ ws, board }) {
  const toast = useToast()
  const router = useRouter()
  const [theme, setTheme] = useState('auto')
  useEffect(() => setTheme(getThemePref()), [])
  const isAdmin = board.me.role === 'admin'

  return (
    <div className="max-w-2xl">
      <Invite code={board.workspace.invite_code} name={board.workspace.name} />

      <div className="grid gap-2 mt-3 sm:grid-cols-2">
        <Link href={`/devir/${ws}/notlar`} className="dv-card p-4 flex items-center gap-3" style={{ textDecoration: 'none', color: 'var(--dv-ink)' }}>
          <Lightbulb size={22} aria-hidden="true" />
          <span>
            <span className="font-extrabold block">Öğrenme notları</span>
            <span className="text-[14px] dv-muted">Vakalardan çıkan dersler, ekipçe</span>
          </span>
        </Link>
        <Link href="/devir?liste=1" className="dv-card p-4 flex items-center gap-3" style={{ textDecoration: 'none', color: 'var(--dv-ink)' }}>
          <RefreshCw size={22} aria-hidden="true" />
          <span>
            <span className="font-extrabold block">Servis değiştir</span>
            <span className="text-[14px] dv-muted">Başka servise katıl ya da yenisini kur</span>
          </span>
        </Link>
      </div>

      <section className="dv-card p-4 mt-3">
        <h2 className="dv-h2 mb-3">Görünüm</h2>
        <Seg
          label="Tema"
          options={[
            ['auto', 'Telefona göre'],
            ['light', 'Açık'],
            ['dark', 'Gece'],
          ]}
          value={theme}
          onChange={(v) => {
            setTheme(v)
            setThemePref(v)
            applyTheme(v)
          }}
        />
        <p className="dv-help mt-2">Ana ekrana eklemek için tarayıcı menüsünden “Ana ekrana ekle”yi seçin; uygulama gibi açılır.</p>
      </section>

      <Profile ws={ws} me={board.me} />

      {isAdmin && <Admin ws={ws} board={board} />}

      <section className="mt-6 mb-4">
        <Button
          variant="danger"
          icon={LogOut}
          onClick={async () => {
            const solo = (board.members || []).length <= 1
            const msg = solo
              ? 'Servisteki son kişisiniz. Ayrılırsanız servis ve tüm kayıtları silinir. Devam edilsin mi?'
              : 'Bu cihaz servisten çıkarılsın mı? Tekrar girmek için davet kodu gerekir.'
            if (!window.confirm(msg)) return
            try {
              await call(ws, 'devir_leave', {})
            } catch (e) {
              // Sunucu tarafı henüz etkin değilse yine de bu cihazdan çık
              if (e.kind !== 'missing' && e.kind !== 'auth') {
                toast(e.message, { tone: 'error' })
                return
              }
            }
            removeMembership(ws)
            resetWorkspace(ws)
            router.replace('/devir?liste=1')
          }}
        >
          Servisten ayrıl
        </Button>
        <p className="dv-help mt-2">Ortak bir hastane bilgisayarındaysanız işiniz bitince ayrılın.</p>
      </section>
    </div>
  )
}

export default function MorePage() {
  const ws = useWsParam()
  return (
    <WorkspaceLayout ws={ws} tab="diger" title="Diğer">
      {(snap) => <More ws={ws} board={snap.data} />}
    </WorkspaceLayout>
  )
}
