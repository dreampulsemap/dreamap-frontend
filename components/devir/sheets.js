// Devir — hızlı işlem pencereleri: hasta ekle, taşı, çıkış, devret,
// tetkik/konsültasyon/görev, vital.
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/router'
import { Button, Chip, Field, Seg, Sheet, ZoneDot } from './ui'
import { useToast } from './Shell'
import { mutate } from '@/lib/devir/store'
import { setPref, getPref } from '@/lib/devir/session'
import { COMPLAINT_CHIPS, CONSULT_CHIPS, TASK_CHIPS, TEST_CHIPS } from '@/lib/devir/constants'
import { KIND, OUTCOME, initialsProblem, personLine, privacyWarning, trUpper } from '@/lib/devir/format'

const pad = (n) => String(n).padStart(2, '0')
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

// "14:20" → bugün 14:20; şu andan ileride ise dün (gece yarısı geçişi)
function timeToIso(value, { future = false } = {}) {
  if (!/^\d{1,2}:\d{2}$/.test(value || '')) return null
  const [h, m] = value.split(':').map(Number)
  const d = new Date()
  d.setHours(h, m, 0, 0)
  if (!future && d.getTime() > Date.now() + 5 * 60000) d.setDate(d.getDate() - 1)
  if (future && d.getTime() < Date.now() - 5 * 60000) d.setDate(d.getDate() + 1)
  return d.toISOString()
}

function useBedIndex(data) {
  return useMemo(() => {
    const byBed = new Map()
    ;(data?.patients || []).forEach((p) => p.bed_id && byBed.set(p.bed_id, p))
    const areas = [...(data?.areas || [])].sort((a, b) => a.sort_order - b.sort_order)
    const beds = data?.beds || []
    return areas.map((a) => ({
      area: a,
      beds: beds.filter((b) => b.area_id === a.id).sort((x, y) => x.sort_order - y.sort_order),
    }))
  }, [data])
}

export function BedPicker({ data, value, onChange, mode = 'admit', currentBedId }) {
  const groups = useBedIndex(data)
  const occupant = useMemo(() => {
    const m = new Map()
    ;(data?.patients || []).forEach((p) => p.bed_id && m.set(p.bed_id, p))
    return m
  }, [data])
  return (
    <div>
      {groups.map(({ area, beds }) => (
        <div key={area.id} className="mb-3">
          <div className="flex items-center gap-2 mb-1.5 font-extrabold text-[14px]">
            <ZoneDot color={area.color} />
            {area.name}
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
            {beds.map((b) => {
              const occ = occupant.get(b.id)
              const isCurrent = b.id === currentBedId
              const disabled = isCurrent || (mode === 'admit' && !!occ)
              const selected = value === b.id
              return (
                <button
                  key={b.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange(b.id)}
                  aria-pressed={selected ? 'true' : 'false'}
                  aria-label={`${b.label}, ${isCurrent ? 'şu anki yatak' : occ ? `dolu: ${occ.initials}` : 'boş'}`}
                  className="rounded-lg text-left px-2 py-1.5 min-h-[48px]"
                  style={{
                    border: `1.5px ${occ ? 'solid' : 'dashed'} ${selected ? 'var(--dv-ink)' : 'var(--dv-line-strong)'}`,
                    background: selected ? 'var(--dv-ink)' : occ ? 'var(--dv-surface-2)' : 'transparent',
                    color: selected ? 'var(--dv-invert)' : 'var(--dv-ink)',
                    opacity: disabled ? 0.4 : 1,
                  }}
                >
                  <span className="block font-extrabold text-[15px] leading-tight">{b.label}</span>
                  <span className="block text-[11px] font-bold leading-tight truncate" style={{ opacity: 0.75 }}>
                    {isCurrent ? 'şu an' : occ ? occ.initials : 'boş'}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

// ------------------------------------------------------------ hasta ekle
export function AdmitSheet({ open, onClose, ws, data, bedId }) {
  const router = useRouter()
  const toast = useToast()
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)

  useEffect(() => {
    if (!open) return
    setForm({
      bed: bedId === undefined ? null : bedId,
      initials: '',
      age: '',
      sex: '',
      complaint: '',
      severity: 'stable',
      arrived: hhmm(new Date()),
      assignMe: getPref('ata-beni', true),
    })
    setErr(null)
  }, [open, bedId])

  if (!form) return null
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const iProblem = form.initials ? initialsProblem(form.initials) : null
  const cWarn = privacyWarning(form.complaint)

  async function submit(openAfter) {
    const problem = initialsProblem(form.initials)
    if (problem) {
      setErr(problem)
      return
    }
    const age = form.age === '' ? null : Number(form.age)
    if (age !== null && (!Number.isInteger(age) || age < 0 || age > 130)) {
      setErr('Yaş 0 ile 130 arasında bir tam sayı olmalı.')
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const p = await mutate(
        ws,
        'devir_admit',
        {
          p_bed_id: form.bed || null,
          p_data: {
            initials: trUpper(form.initials.trim()),
            age,
            sex: form.sex || null,
            complaint: form.complaint.trim(),
            severity: form.severity,
            arrived_at: timeToIso(form.arrived) || undefined,
            assign_me: form.assignMe,
          },
        },
        { patientId: null }
      )
      setPref('ata-beni', form.assignMe)
      onClose()
      if (openAfter) router.push(`/devir/${ws}/hasta/${p.id}`)
      else toast(`${p.bed_label && form.bed ? p.bed_label : 'Yatak bekleyenlere'} eklendi: ${personLine(p)}`)
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Hasta ekle"
      footer={
        <>
          <Button onClick={() => submit(false)} disabled={busy}>
            Yalnızca ekle
          </Button>
          <Button variant="primary" className="flex-1" onClick={() => submit(true)} disabled={busy}>
            Ekle ve dosyayı aç
          </Button>
        </>
      }
    >
      <Field label="Yatak">
        <BedPicker data={data} value={form.bed} onChange={(v) => set('bed', v)} mode="admit" />
        <Chip pressed={!form.bed} onClick={() => set('bed', null)}>
          Yatak bekliyor (yataksız)
        </Chip>
      </Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Baş harfler" className="col-span-1" warn={iProblem}>
          <input
            className="dv-input"
            value={form.initials}
            maxLength={8}
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="A.Y."
            onChange={(e) => set('initials', trUpper(e.target.value))}
          />
        </Field>
        <Field label="Yaş">
          <input
            className="dv-input"
            inputMode="numeric"
            value={form.age}
            maxLength={3}
            onChange={(e) => set('age', e.target.value.replace(/\D/g, ''))}
          />
        </Field>
        <Field label="Cinsiyet">
          <Seg
            label="Cinsiyet"
            options={[
              ['E', 'E'],
              ['K', 'K'],
            ]}
            value={form.sex}
            onChange={(v) => set('sex', form.sex === v ? '' : v)}
          />
        </Field>
      </div>
      <Field label="Şikayet" warn={cWarn}>
        <input
          className="dv-input"
          value={form.complaint}
          maxLength={300}
          placeholder="Başvuru şikayeti"
          onChange={(e) => set('complaint', e.target.value)}
        />
        <div className="dv-scroll-x mt-2 pb-1">
          {COMPLAINT_CHIPS.map((c) => (
            <Chip key={c} pressed={form.complaint === c} onClick={() => set('complaint', c)}>
              {c}
            </Chip>
          ))}
        </div>
      </Field>
      <div className="flex flex-wrap gap-x-4">
        <Field label="Durum">
          <Seg
            className="dv-seg-sev"
            label="Durum"
            options={[
              ['stable', 'Stabil'],
              ['watch', 'Dikkat'],
              ['critical', 'Kritik'],
            ]}
            value={form.severity}
            onChange={(v) => set('severity', v)}
          />
        </Field>
        <Field label="Geliş saati">
          <input
            type="time"
            className="dv-input"
            style={{ width: 120 }}
            value={form.arrived}
            onChange={(e) => set('arrived', e.target.value)}
          />
        </Field>
      </div>
      <label className="flex items-center gap-3 min-h-[44px] font-bold cursor-pointer">
        <input
          type="checkbox"
          checked={form.assignMe}
          onChange={(e) => set('assignMe', e.target.checked)}
          style={{ width: 20, height: 20 }}
        />
        Bu hastayı ben takip ediyorum
      </label>
      <p className="dv-help">Ad-soyad, TC veya protokol numarası yazmayın; baş harf, yaş ve cinsiyet yeterli.</p>
      {err && (
        <p className="dv-warn" role="alert">
          {err}
        </p>
      )}
    </Sheet>
  )
}

// ------------------------------------------------------------ taşı
export function MoveSheet({ open, onClose, ws, data, patient }) {
  const toast = useToast()
  const [target, setTarget] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  useEffect(() => {
    if (open) {
      setTarget(null)
      setErr(null)
    }
  }, [open])
  if (!patient) return null
  const occupant = target ? (data?.patients || []).find((x) => x.bed_id === target) : null

  async function go(bedId) {
    setBusy(true)
    setErr(null)
    try {
      const r = await mutate(ws, 'devir_move', { p_patient_id: patient.id, p_bed_id: bedId }, { patientId: patient.id })
      onClose()
      toast(r?.swapped ? 'Hastalar yer değiştirdi' : bedId ? 'Taşındı' : 'Yatak bekleyenlere alındı')
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`${personLine(patient)} için yeni yatak`}
      footer={
        <>
          {patient.bed_id && (
            <Button onClick={() => go(null)} disabled={busy}>
              Yataktan al
            </Button>
          )}
          <Button variant="primary" className="flex-1" disabled={!target || busy} onClick={() => go(target)}>
            {occupant ? `${occupant.initials} ile yer değiştir` : 'Taşı'}
          </Button>
        </>
      }
    >
      <BedPicker data={data} value={target} onChange={setTarget} mode="move" currentBedId={patient.bed_id} />
      {occupant && (
        <p className="dv-help">
          Seçilen yatakta {personLine(occupant)} var. İkisi yer değiştirir
          {patient.bed_id ? '' : '; o hasta yatak bekleyenlere geçer'}.
        </p>
      )}
      {err && (
        <p className="dv-warn" role="alert">
          {err}
        </p>
      )}
    </Sheet>
  )
}

// ------------------------------------------------------------ çıkış
export function DischargeSheet({ open, onClose, ws, patient, onDone }) {
  const [outcome, setOutcome] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  useEffect(() => {
    if (!open || !patient) return
    const guess = { discharge: 'discharge', admit: 'admit', icu: 'icu', transfer: 'transfer' }[patient.disposition]
    setOutcome(guess || null)
    setNote(patient.disposition_note || '')
    setErr(null)
  }, [open, patient])
  if (!patient) return null

  async function go() {
    setBusy(true)
    setErr(null)
    try {
      await mutate(ws, 'devir_discharge', { p_patient_id: patient.id, p_outcome: outcome, p_note: note.trim() }, { patientId: patient.id })
      onClose()
      onDone && onDone()
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Çıkış: ${patient.bed_id ? patient.bed_label + ' ' : ''}${personLine(patient)}`}
      footer={
        <Button variant="primary" block disabled={!outcome || busy} onClick={go}>
          Çıkışı kaydet
        </Button>
      }
    >
      <Field label="Nasıl ayrıldı?">
        <div className="dv-chips">
          {Object.entries(OUTCOME).map(([k, v]) => (
            <Chip key={k} pressed={outcome === k} onClick={() => setOutcome(k)}>
              {v}
            </Chip>
          ))}
        </div>
      </Field>
      <Field label="Not (isteğe bağlı)" help="Örn. hangi servise yattı, nereye sevk edildi.">
        <input className="dv-input" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <p className="dv-help">
        Yatak boşalır, kayıt Geçmiş sekmesine geçer ve servisin saklama süresi dolunca kalıcı olarak silinir.
      </p>
      {err && (
        <p className="dv-warn" role="alert">
          {err}
        </p>
      )}
    </Sheet>
  )
}

// ------------------------------------------------------------ devret / devral
export function AssignSheet({ open, onClose, ws, data, patientIds, currentId, title }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const meId = data?.me?.id
  const members = [...(data?.members || [])].sort((a, b) =>
    a.id === meId ? -1 : b.id === meId ? 1 : a.display_name.localeCompare(b.display_name, 'tr')
  )

  async function pick(memberId) {
    setBusy(true)
    try {
      const r = await mutate(ws, 'devir_assign', { p_patient_ids: patientIds, p_member_id: memberId }, {
        patientId: patientIds.length === 1 ? patientIds[0] : null,
      })
      onClose()
      const who = memberId ? members.find((m) => m.id === memberId)?.display_name : null
      toast(r?.count ? (who ? `${r.count} hasta → ${who}` : 'Sorumlu kaldırıldı') : 'Değişiklik yok')
    } catch (e) {
      toast(e.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={title || 'Sorumlu seç'}>
      <ul>
        {members.map((m) => (
          <li key={m.id}>
            <button
              type="button"
              disabled={busy}
              onClick={() => pick(m.id)}
              className="w-full flex items-center gap-3 min-h-[52px] px-2 rounded-lg text-left"
              style={{
                background: m.id === currentId ? 'var(--dv-surface-2)' : 'transparent',
                border: 0,
                color: 'var(--dv-ink)',
                cursor: 'pointer',
              }}
            >
              <span className="font-extrabold">{m.id === meId ? `Ben (${m.display_name})` : m.display_name}</span>
              {m.title && <span className="dv-muted">{m.title}</span>}
              {m.id === currentId && <span className="ml-auto text-[13px] dv-muted font-bold">şu anki</span>}
            </button>
          </li>
        ))}
      </ul>
      <Button size="sm" variant="ghost" className="mt-2" disabled={busy} onClick={() => pick(null)}>
        Sorumluyu kaldır
      </Button>
    </Sheet>
  )
}

// ------------------------------------------------------------ tetkik / kons / görev
const CHIPS = { test: TEST_CHIPS, consult: CONSULT_CHIPS, task: TASK_CHIPS }

export function ItemSheet({ open, onClose, ws, patientId, kind, members, meId }) {
  const toast = useToast()
  const [picked, setPicked] = useState([])
  const [custom, setCustom] = useState('')
  const [due, setDue] = useState('')
  const [assignee, setAssignee] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  useEffect(() => {
    if (open) {
      setPicked([])
      setCustom('')
      setDue('')
      setAssignee('')
      setErr(null)
    }
  }, [open, kind])
  if (!kind) return null

  const toggle = (t) => setPicked((list) => (list.includes(t) ? list.filter((x) => x !== t) : [...list, t]))
  const titles = [...picked, ...custom.split(',').map((x) => x.trim())].filter(Boolean)

  async function go() {
    setBusy(true)
    setErr(null)
    try {
      await mutate(
        ws,
        'devir_add_items',
        {
          p_patient_id: patientId,
          p_kind: kind,
          p_titles: titles,
          p_due_at: due ? timeToIso(due, { future: true }) : null,
          p_assignee: assignee || null,
        },
        { patientId }
      )
      onClose()
      toast(`${titles.length} ${KIND[kind].toLocaleLowerCase('tr-TR')} eklendi`)
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  const heading = { test: 'Tetkik iste', consult: 'Konsültasyon iste', task: 'Görev ekle' }[kind]
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={heading}
      footer={
        <Button variant="primary" block disabled={!titles.length || busy} onClick={go}>
          {titles.length > 1 ? `${titles.length} kayıt ekle` : 'Ekle'}
        </Button>
      }
    >
      <div className="dv-chips mb-3">
        {CHIPS[kind].map((t) => (
          <Chip key={t} pressed={picked.includes(t)} onClick={() => toggle(t)}>
            {t}
          </Chip>
        ))}
      </div>
      <Field label="Listede yoksa" help="Birden fazlaysa virgülle ayırın.">
        <input className="dv-input" value={custom} onChange={(e) => setCustom(e.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-x-4">
        <Field label={kind === 'task' ? 'Ne zaman?' : 'Kontrol saati (isteğe bağlı)'}>
          <div className="flex items-center gap-2">
            <input type="time" className="dv-input" style={{ width: 120 }} value={due} onChange={(e) => setDue(e.target.value)} />
            {[30, 60, 120].map((m) => (
              <Chip
                key={m}
                pressed={false}
                onClick={() => setDue(hhmm(new Date(Date.now() + m * 60000)))}
              >
                +{m >= 60 ? `${m / 60} sa` : `${m} dk`}
              </Chip>
            ))}
          </div>
        </Field>
        {kind === 'task' && (
          <Field label="Kim yapacak?">
            <select className="dv-input" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">Belirtilmedi</option>
              {(members || []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id === meId ? `Ben (${m.display_name})` : m.display_name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      {err && (
        <p className="dv-warn" role="alert">
          {err}
        </p>
      )}
    </Sheet>
  )
}

// ------------------------------------------------------------ vital
const VITAL_FIELDS = [
  ['sbp', 'Sistolik', 'mmHg', 0, 350],
  ['dbp', 'Diastolik', 'mmHg', 0, 250],
  ['hr', 'Nabız', '/dk', 0, 300],
  ['spo2', 'SpO₂', '%', 0, 100],
  ['rr', 'Solunum', '/dk', 0, 80],
  ['temp', 'Ateş', '°C', 25, 45],
  ['glucose', 'KŞ', 'mg/dL', 0, 3000],
  ['gcs', 'GKS', '', 3, 15],
  ['pain', 'Ağrı', '/10', 0, 10],
]

export function VitalsSheet({ open, onClose, ws, patientId }) {
  const toast = useToast()
  const [v, setV] = useState({})
  const [time, setTime] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  useEffect(() => {
    if (open) {
      setV({})
      setTime(hhmm(new Date()))
      setErr(null)
    }
  }, [open])

  async function go() {
    const payload = {}
    for (const [k, label, , min, max] of VITAL_FIELDS) {
      const raw = String(v[k] ?? '').replace(',', '.').trim()
      if (!raw) continue
      const n = Number(raw)
      if (!Number.isFinite(n) || n < min || n > max) {
        setErr(`${label} ${min}–${max} aralığında olmalı.`)
        return
      }
      payload[k] = k === 'temp' ? n : Math.round(n)
    }
    if (!Object.keys(payload).length) {
      setErr('En az bir değer girin.')
      return
    }
    payload.taken_at = timeToIso(time) || undefined
    setBusy(true)
    setErr(null)
    try {
      await mutate(ws, 'devir_add_vitals', { p_patient_id: patientId, p_v: payload }, { patientId })
      onClose()
      toast('Vital kaydedildi')
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Vital ekle"
      footer={
        <Button variant="primary" block disabled={busy} onClick={go}>
          Kaydet
        </Button>
      }
    >
      <div className="grid grid-cols-3 gap-2">
        {VITAL_FIELDS.map(([k, label, unit]) => (
          <Field key={k} label={unit ? `${label} (${unit})` : label} className="mb-1">
            <input
              className="dv-input text-center font-extrabold"
              inputMode="decimal"
              value={v[k] ?? ''}
              onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value.replace(/[^\d.,]/g, '') }))}
            />
          </Field>
        ))}
      </div>
      <Field label="Ölçüm saati" className="mt-2">
        <input type="time" className="dv-input" style={{ width: 120 }} value={time} onChange={(e) => setTime(e.target.value)} />
      </Field>
      {err && (
        <p className="dv-warn" role="alert">
          {err}
        </p>
      )}
    </Sheet>
  )
}
