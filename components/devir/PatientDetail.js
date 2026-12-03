// Devir — hasta dosyası.
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/router'
import {
  ArrowRightLeft,
  Check,
  Copy,
  DoorOpen,
  FlaskConical,
  Lightbulb,
  ListChecks,
  MoreHorizontal,
  Pencil,
  Plus,
  Stethoscope,
  Trash2,
  Undo2,
  UserCheck,
} from 'lucide-react'
import EditableText from './EditableText'
import { AssignSheet, BedPicker, DischargeSheet, ItemSheet, MoveSheet, VitalsSheet } from './sheets'
import { Button, Chip, ErrorBox, Field, Loading, Seg, Sheet, useNow } from './ui'
import { useToast } from './Shell'
import { call, mutate, useRemote } from '@/lib/devir/store'
import { COMORBIDITY_CHIPS, EXAM_TEMPLATE, FLAG_CHIPS } from '@/lib/devir/constants'
import {
  DISPOSITION,
  KIND_PLURAL,
  OUTCOME,
  ageSex,
  copyText,
  describeEvent,
  fmtClock,
  fmtDateTime,
  fmtDuration,
  handoverText,
  initialsProblem,
  itemDue,
  losLevel,
  memberName,
  personLine,
  trUpper,
} from '@/lib/devir/format'

const SECTIONS = [
  ['ozet', 'Özet'],
  ['isler', 'İşler'],
  ['vitaller', 'Vitaller'],
  ['oyku', 'Öykü'],
  ['plan', 'Plan'],
  ['notlar', 'Notlar'],
]

const pad = (n) => String(n).padStart(2, '0')

export default function PatientDetail({ ws, pid, board }) {
  const router = useRouter()
  const toast = useToast()
  const now = useNow(30000)
  const remote = useRemote(ws, 'devir_patient', { p_patient_id: pid }, {
    enabled: !!pid,
    match: (pl) => !pl.p || pl.p === pid,
  })
  const [sheet, setSheet] = useState(null) // move | discharge | assign | item:<kind> | vitals | identity | more | pearl | reopen
  const data = remote.data
  const p = data?.patient
  const boardP = (board?.patients || []).find((x) => x.id === pid)

  // Panodaki kopya daha yeniyse (başka cihazda değişti) dosyayı tazele.
  useEffect(() => {
    if (boardP && p && boardP.updated_at !== p.updated_at) remote.reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardP?.updated_at])

  const setPatient = (np) => remote.setData({ ...data, patient: np })
  const members = board?.members || []
  const meId = board?.me?.id
  const isAdmin = board?.me?.role === 'admin'

  if (remote.loading && !data) return <Loading />
  if (remote.error && !data) {
    return (
      <ErrorBox
        error={
          remote.error.kind === 'notfound'
            ? { message: 'Bu kayıt artık yok: silinmiş ya da saklama süresi dolmuş olabilir.' }
            : remote.error
        }
        onRetry={remote.error.kind === 'notfound' ? null : remote.reload}
      />
    )
  }
  if (!p) return null

  const active = p.status === 'active'
  const items = data.items || []
  const lastVital = (data.vitals || [])[0] || null
  const resp = memberName(members, p.responsible_member_id)

  async function patch(fields, msg) {
    try {
      const res = await mutate(ws, 'devir_update_patient', { p_patient_id: p.id, p_patch: fields }, { patientId: p.id })
      if (res?.patient) setPatient(res.patient)
      if (msg) toast(msg)
    } catch (e) {
      toast(e.message, { tone: 'error' })
    }
  }

  async function copy() {
    const ok = await copyText(handoverText(p, items, lastVital, members, now))
    toast(ok ? 'Devir metni kopyalandı' : 'Kopyalanamadı', { tone: ok ? 'info' : 'error' })
  }

  async function remove() {
    setSheet(null)
    if (!window.confirm(`${personLine(p)} kaydı ve tüm geçmişi kalıcı olarak silinsin mi?`)) return
    try {
      await mutate(ws, 'devir_delete_patient', { p_patient_id: p.id }, { patientId: p.id })
      toast('Kayıt silindi')
      router.replace(`/devir/${ws}`)
    } catch (e) {
      toast(e.message, { tone: 'error' })
    }
  }

  const jump = (id) => document.getElementById(`b-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div className="max-w-3xl mx-auto">
      {/* Kimlik şeridi */}
      <div className="flex items-start gap-3">
        <div
          className="rounded-lg px-3 py-1.5 text-center"
          style={{
            background: active ? `var(--dv-zone-${p.area_color || 'gray'})` : 'var(--dv-surface-2)',
            color: !active ? 'var(--dv-muted)' : p.area_color === 'yellow' ? '#111827' : '#fff',
            minWidth: 64,
          }}
        >
          <div className="text-[26px] font-extrabold leading-tight" style={{ textShadow: active && p.area_color !== 'yellow' ? '0 1px 2px rgba(0,0,0,.25)' : 'none' }}>
            {p.bed_id ? p.bed_label : '—'}
          </div>
          <div className="text-[11px] font-extrabold leading-tight" style={{ opacity: 0.9 }}>
            {p.bed_id ? p.area_name : active ? 'yatak bekliyor' : 'çıkış yaptı'}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            className="flex items-center gap-2 bg-transparent border-0 p-0 cursor-pointer text-left"
            style={{ color: 'var(--dv-ink)' }}
            onClick={() => setSheet('identity')}
            aria-label="Kimlik bilgilerini düzenle"
          >
            <span className="text-[26px] font-extrabold leading-tight">{p.initials}</span>
            <span className="text-[20px] font-bold dv-muted">{ageSex(p)}</span>
            <Pencil size={16} className="dv-muted" aria-hidden="true" />
          </button>
          <div className="text-[15px] font-bold mt-0.5">
            Geliş {fmtClock(p.arrived_at)},{' '}
            <span className="dv-los" data-l={active ? losLevel(p.arrived_at, now) : 'normal'}>
              {active
                ? `acilde ${fmtDuration(now - new Date(p.arrived_at).getTime())}`
                : `kalış ${fmtDuration(new Date(p.discharged_at).getTime() - new Date(p.arrived_at).getTime())}`}
            </span>
          </div>
        </div>
      </div>

      {!active && (
        <div className="dv-card p-3 mt-3" style={{ borderColor: 'var(--dv-line-strong)' }}>
          <p className="font-extrabold">
            Çıkış: {OUTCOME[p.outcome] || 'Çıkış yapıldı'}, {fmtDateTime(p.discharged_at)}
          </p>
          {p.outcome_note && <p className="dv-muted mt-0.5">{p.outcome_note}</p>}
          <Button size="sm" icon={Undo2} className="mt-2" onClick={() => setSheet('reopen')}>
            Yanlışlıkla mı? Yeniden aç
          </Button>
        </div>
      )}

      {/* Durum ve sorumlu */}
      <div className="flex flex-wrap items-center gap-2 mt-3">
        <Seg
          className="dv-seg-sev"
          label="Durum"
          options={[
            ['stable', 'Stabil'],
            ['watch', 'Dikkat'],
            ['critical', 'Kritik'],
          ]}
          value={p.severity}
          onChange={(v) => v !== p.severity && patch({ severity: v })}
        />
        <button type="button" className="dv-chip" onClick={() => setSheet('assign')}>
          <UserCheck size={16} aria-hidden="true" />
          {resp ? (p.responsible_member_id === meId ? 'Sorumlu: ben' : `Sorumlu: ${resp}`) : 'Sorumlu yok'}
        </button>
        {resp && p.responsible_member_id !== meId && active && (
          <button
            type="button"
            className="dv-chip"
            onClick={async () => {
              try {
                await mutate(ws, 'devir_assign', { p_patient_ids: [p.id], p_member_id: meId }, { patientId: p.id })
                toast('Hastayı devraldınız')
              } catch (e) {
                toast(e.message, { tone: 'error' })
              }
            }}
          >
            Devral
          </button>
        )}
      </div>

      {/* İşlemler */}
      <div className="flex flex-wrap gap-2 mt-3 dv-noprint">
        {active && (
          <Button size="sm" icon={ArrowRightLeft} onClick={() => setSheet('move')}>
            Taşı
          </Button>
        )}
        {active && (
          <Button size="sm" icon={DoorOpen} onClick={() => setSheet('discharge')}>
            Çıkış ver
          </Button>
        )}
        <Button size="sm" icon={Copy} onClick={copy}>
          Kopyala
        </Button>
        <Button size="sm" icon={MoreHorizontal} onClick={() => setSheet('more')} aria-label="Diğer işlemler" title="Diğer işlemler" />
      </div>

      {/* Bölüm atlama */}
      <div className="dv-scroll-x mt-4 pb-1 sticky z-10 dv-noprint" style={{ top: 'calc(57px + env(safe-area-inset-top, 0px))', background: 'var(--dv-bg)', paddingTop: 6 }}>
        {SECTIONS.map(([id, t]) => (
          <button key={id} type="button" className="dv-chip" onClick={() => jump(id)}>
            {t}
          </button>
        ))}
      </div>

      {/* Özet */}
      <section id="b-ozet" className="dv-section">
        <EditableText ws={ws} patient={p} field="complaint" label="Şikayet" multiline={false} maxLength={300} onPatient={setPatient} />
        <EditableText ws={ws} patient={p} field="assessment" label="Ön tanı / değerlendirme" minRows={1} maxLength={2000} onPatient={setPatient} />
        <Field label="Uyarılar">
          <div className="dv-chips">
            {FLAG_CHIPS.map((f) => {
              const on = (p.flags || []).includes(f)
              return (
                <Chip
                  key={f}
                  pressed={on}
                  onClick={() => patch({ flags: on ? p.flags.filter((x) => x !== f) : [...(p.flags || []), f] })}
                >
                  {f}
                </Chip>
              )
            })}
          </div>
        </Field>
        <EditableText
          ws={ws}
          patient={p}
          field="allergies"
          label="Alerji"
          multiline={false}
          maxLength={500}
          placeholder="Bilinen alerji"
          onPatient={setPatient}
          tools={[{ label: 'Bilinen alerji yok', run: (api) => api.set('Yok') }]}
        />
      </section>

      {/* İşler */}
      <section id="b-isler" className="dv-section">
        <h2 className="dv-h2 mb-2">Tetkik, konsültasyon, görev</h2>
        <div className="flex flex-wrap gap-2 mb-3 dv-noprint">
          <Button size="sm" icon={FlaskConical} onClick={() => setSheet('item:test')}>
            Tetkik
          </Button>
          <Button size="sm" icon={Stethoscope} onClick={() => setSheet('item:consult')}>
            Konsültasyon
          </Button>
          <Button size="sm" icon={ListChecks} onClick={() => setSheet('item:task')}>
            Görev
          </Button>
        </div>
        {items.length === 0 && <p className="dv-muted">Henüz istem yok.</p>}
        {['test', 'consult', 'task'].map((kind) => {
          const list = items.filter((i) => i.kind === kind)
          if (!list.length) return null
          const order = { pending: 0, done: 1, cancelled: 2 }
          list.sort((a, b) => order[a.status] - order[b.status] || new Date(a.created_at) - new Date(b.created_at))
          return (
            <div key={kind} className="mb-3">
              <h3 className="dv-h3 mb-1">{KIND_PLURAL[kind]}</h3>
              <ul className="dv-card overflow-hidden">
                {list.map((it, n) => (
                  <ItemRow key={it.id} ws={ws} item={it} members={members} now={now} first={n === 0} />
                ))}
              </ul>
            </div>
          )
        })}
      </section>

      {/* Vitaller */}
      <section id="b-vitaller" className="dv-section">
        <div className="flex items-center gap-2 mb-2">
          <h2 className="dv-h2 flex-1">Vitaller</h2>
          <Button size="sm" icon={Plus} onClick={() => setSheet('vitals')} className="dv-noprint">
            Vital ekle
          </Button>
        </div>
        <Vitals ws={ws} vitals={data.vitals || []} />
      </section>

      {/* Öykü ve muayene */}
      <section id="b-oyku" className="dv-section">
        <h2 className="dv-h2 mb-2">Öykü ve muayene</h2>
        <EditableText ws={ws} patient={p} field="history" label="Anamnez" minRows={3} onPatient={setPatient} />
        <Field label="Kronik hastalıklar">
          <ComorbidityPicker value={p.comorbidities || []} onChange={(v) => patch({ comorbidities: v })} />
        </Field>
        <EditableText ws={ws} patient={p} field="pmh_note" label="Özgeçmiş ayrıntısı, operasyonlar" minRows={1} maxLength={4000} onPatient={setPatient} />
        <EditableText ws={ws} patient={p} field="medications" label="Kullandığı ilaçlar" minRows={2} maxLength={4000} onPatient={setPatient} />
        <EditableText
          ws={ws}
          patient={p}
          field="exam"
          label="Fizik muayene"
          minRows={3}
          onPatient={setPatient}
          tools={[{ label: 'Normal muayene şablonu', run: (api) => api.insert(EXAM_TEMPLATE) }]}
        />
      </section>

      {/* Yapılanlar ve plan */}
      <section id="b-plan" className="dv-section">
        <h2 className="dv-h2 mb-2">Yapılanlar ve plan</h2>
        <EditableText
          ws={ws}
          patient={p}
          field="done_text"
          label="Yapılanlar (tedavi, girişim)"
          minRows={3}
          onPatient={setPatient}
          tools={[
            {
              label: 'Saat ekle',
              run: (api) => {
                const d = new Date()
                api.insert(`[${pad(d.getHours())}:${pad(d.getMinutes())}] `)
              },
            },
          ]}
        />
        <EditableText ws={ws} patient={p} field="plan" label="Plan" minRows={2} maxLength={4000} onPatient={setPatient} />
        <EditableText
          ws={ws}
          patient={p}
          field="watch_for"
          label="Dikkat edilecekler (eğer … olursa …)"
          placeholder="Örn. göğüs ağrısı tekrarlarsa EKG çek, kardiyolojiye haber ver"
          minRows={2}
          maxLength={2000}
          onPatient={setPatient}
        />
        <Field label="Planlanan çıkış">
          <div className="dv-chips">
            {Object.entries(DISPOSITION).map(([k, v]) => (
              <Chip key={k} pressed={p.disposition === k} onClick={() => p.disposition !== k && patch({ disposition: k })}>
                {v}
              </Chip>
            ))}
          </div>
        </Field>
        <EditableText
          ws={ws}
          patient={p}
          field="disposition_note"
          label="Yatış / çıkış notu"
          placeholder="Örn. Kardiyoloji yatış onayı verdi, yer bekleniyor"
          multiline={false}
          maxLength={500}
          onPatient={setPatient}
        />
      </section>

      {/* Notlar ve zaman çizelgesi */}
      <section id="b-notlar" className="dv-section">
        <h2 className="dv-h2 mb-2">Notlar ve geçmiş</h2>
        <NoteComposer ws={ws} patientId={p.id} />
        <Timeline ws={ws} data={data} meId={meId} isAdmin={isAdmin} />
      </section>

      <p className="text-[13px] dv-muted mt-8">
        Ekleyen {p.created_by_name || '—'}, {fmtDateTime(p.created_at)}. Son değişiklik {p.updated_by_name || '—'},{' '}
        {fmtDateTime(p.updated_at)}.
      </p>

      {/* Pencereler */}
      <MoveSheet open={sheet === 'move'} onClose={() => setSheet(null)} ws={ws} data={board} patient={p} />
      <DischargeSheet
        open={sheet === 'discharge'}
        onClose={() => setSheet(null)}
        ws={ws}
        patient={p}
        onDone={() => {
          toast(`${personLine(p)} çıkışı kaydedildi`)
          router.push(`/devir/${ws}`)
        }}
      />
      <AssignSheet
        open={sheet === 'assign'}
        onClose={() => setSheet(null)}
        ws={ws}
        data={board}
        patientIds={[p.id]}
        currentId={p.responsible_member_id}
        title="Hastayı devret"
      />
      <ItemSheet
        open={String(sheet).startsWith('item:')}
        onClose={() => setSheet(null)}
        ws={ws}
        patientId={p.id}
        kind={String(sheet).startsWith('item:') ? sheet.slice(5) : null}
        members={members}
        meId={meId}
      />
      <VitalsSheet open={sheet === 'vitals'} onClose={() => setSheet(null)} ws={ws} patientId={p.id} />
      <IdentitySheet open={sheet === 'identity'} onClose={() => setSheet(null)} patient={p} onSave={(f) => patch(f, 'Kaydedildi')} />
      <ReopenSheet open={sheet === 'reopen'} onClose={() => setSheet(null)} ws={ws} board={board} patient={p} />
      <PearlSheet open={sheet === 'pearl'} onClose={() => setSheet(null)} ws={ws} context={p.complaint} />
      <Sheet open={sheet === 'more'} onClose={() => setSheet(null)} title="Diğer işlemler">
        <div className="flex flex-col gap-2">
          <Button icon={Lightbulb} onClick={() => setSheet('pearl')}>
            Bu vakadan öğrenme notu ekle
          </Button>
          <Button icon={Copy} onClick={copy}>
            Devir metnini kopyala
          </Button>
          {(isAdmin || p.created_by === meId) && (
            <Button variant="danger" icon={Trash2} onClick={remove}>
              Kaydı kalıcı olarak sil
            </Button>
          )}
        </div>
        <p className="dv-help mt-3">Kopyalanan metin baş harf ve yaş içerir; mesajlaşma uygulamalarına yapıştırmayın.</p>
      </Sheet>
    </div>
  )
}

// ------------------------------------------------------------ iş satırı
function ItemRow({ ws, item, members, now, first }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [result, setResult] = useState(item.result || '')
  useEffect(() => setResult(item.result || ''), [item.result])
  const due = itemDue(item, now)
  const assignee = memberName(members, item.assignee_member_id)

  async function upd(patchObj, msg) {
    try {
      await mutate(ws, 'devir_update_item', { p_item_id: item.id, p_patch: patchObj }, { patientId: item.patient_id })
      if (msg) toast(msg)
    } catch (e) {
      toast(e.message, { tone: 'error' })
    }
  }

  const done = item.status === 'done'
  const cancelled = item.status === 'cancelled'
  const doneWord = item.kind === 'test' ? 'Sonuçlandı' : item.kind === 'consult' ? 'Değerlendirdi' : 'Yapıldı'

  return (
    <li className="px-3 py-2" style={first ? undefined : { borderTop: '1px solid var(--dv-line)' }}>
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => upd({ status: done ? 'pending' : 'done' })}
          aria-label={done ? `${item.title}: bekliyor olarak işaretle` : `${item.title}: ${doneWord.toLocaleLowerCase('tr-TR')} olarak işaretle`}
          className="flex items-center justify-center rounded-md flex-shrink-0 mt-0.5"
          style={{
            width: 28,
            height: 28,
            border: `2px solid ${done ? 'var(--dv-ok)' : 'var(--dv-line-strong)'}`,
            background: done ? 'var(--dv-ok)' : 'transparent',
            color: '#fff',
            cursor: 'pointer',
          }}
        >
          {done && <Check size={18} aria-hidden="true" />}
        </button>
        <button
          type="button"
          className="min-w-0 flex-1 text-left bg-transparent border-0 p-0 cursor-pointer"
          style={{ color: 'var(--dv-ink)' }}
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
        >
          <span className={`font-extrabold ${cancelled ? 'line-through dv-muted' : ''}`}>{item.title}</span>
          {item.flagged && (
            <span className="dv-tag dv-tag-alert ml-2" style={{ verticalAlign: 'middle' }}>
              Anormal
            </span>
          )}
          <span className="block text-[13px] dv-muted">
            {done
              ? `${doneWord} ${fmtClock(item.done_at)}${item.done_by_name ? `, ${item.done_by_name}` : ''}`
              : cancelled
                ? 'İptal edildi'
                : `İstendi ${fmtClock(item.created_at)}${item.created_by_name ? `, ${item.created_by_name}` : ''}`}
            {item.due_at && item.status === 'pending' && (
              <span style={{ color: due === 'overdue' ? 'var(--dv-critical)' : due === 'soon' ? 'var(--dv-watch)' : undefined, fontWeight: 800 }}>
                {due === 'overdue' ? `, gecikti (${fmtClock(item.due_at)})` : `, saat ${fmtClock(item.due_at)}`}
              </span>
            )}
            {assignee && `, ${assignee} yapacak`}
          </span>
          {item.result && !open && <span className="block text-[15px] mt-0.5 whitespace-pre-wrap">{item.result}</span>}
        </button>
      </div>
      {open && (
        <div className="mt-2 pl-10">
          {item.kind !== 'task' && (
            <Field label={item.kind === 'test' ? 'Sonuç' : 'Öneri'}>
              <textarea
                className="dv-input"
                rows={2}
                style={{ overflow: 'auto' }}
                value={result}
                maxLength={2000}
                onChange={(e) => setResult(e.target.value)}
                onBlur={() => result !== (item.result || '') && upd({ result }, 'Kaydedildi')}
              />
            </Field>
          )}
          <div className="flex flex-wrap gap-2">
            {item.kind !== 'task' && (
              <Chip pressed={item.flagged} onClick={() => upd({ flagged: !item.flagged })}>
                Anormal / dikkat
              </Chip>
            )}
            {item.status !== 'cancelled' ? (
              <Button size="sm" onClick={() => upd({ status: 'cancelled' }, 'İptal edildi')}>
                İptal et
              </Button>
            ) : (
              <Button size="sm" onClick={() => upd({ status: 'pending' })}>
                Geri al
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              icon={Trash2}
              onClick={async () => {
                if (!window.confirm(`${item.title} silinsin mi?`)) return
                try {
                  await mutate(ws, 'devir_delete_item', { p_item_id: item.id }, { patientId: item.patient_id })
                } catch (e) {
                  toast(e.message, { tone: 'error' })
                }
              }}
            >
              Sil
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}

// ------------------------------------------------------------ vitaller
const READOUTS = [
  ['hr', 'Nabız', '--dv-v-hr', (v) => v.hr],
  ['spo2', 'SpO₂', '--dv-v-spo2', (v) => (v.spo2 ? `${v.spo2}` : null), '%'],
  ['bp', 'TA', '--dv-v-bp', (v) => (v.sbp || v.dbp ? `${v.sbp ?? '?'}/${v.dbp ?? '?'}` : null)],
  ['rr', 'Solunum', '--dv-v-rr', (v) => v.rr],
  ['temp', 'Ateş', '--dv-v-temp', (v) => v.temp, '°'],
  ['glucose', 'KŞ', '--dv-v-glu', (v) => v.glucose],
]

function Vitals({ ws, vitals }) {
  const toast = useToast()
  const [all, setAll] = useState(false)
  if (!vitals.length) return <p className="dv-muted">Henüz vital girilmedi.</p>
  const last = vitals[0]
  // Her parametre için en son ölçülen değer (her ölçümde hepsi girilmeyebilir)
  const latest = (fn) => {
    for (const v of vitals) {
      const x = fn(v)
      if (x !== null && x !== undefined && x !== '') return { x, at: v.taken_at }
    }
    return null
  }
  const shown = all ? vitals : vitals.slice(0, 6)
  return (
    <>
      <div className="dv-monitor" aria-label="Son vitaller">
        {READOUTS.map(([k, label, color, fn, unit]) => {
          const r = latest(fn)
          return (
            <div key={k} className="dv-vital">
              <div className="dv-vital-k">{label}</div>
              <div className="dv-vital-v" style={{ '--c': r ? `var(${color})` : 'var(--dv-muted)' }}>
                {r ? r.x : '—'}
                {r && unit && <small>{unit}</small>}
              </div>
            </div>
          )
        })}
      </div>
      <p className="text-[13px] dv-muted mt-1">
        Son ölçüm {fmtClock(last.taken_at)}
        {last.created_by_name ? `, ${last.created_by_name}` : ''}
        {last.gcs ? `. GKS ${last.gcs}` : ''}
        {last.pain !== null && last.pain !== undefined ? `. Ağrı ${last.pain}/10` : ''}
      </p>
      {vitals.length > 1 && (
        <div className="overflow-x-auto mt-3">
          <table className="w-full text-[14px]" style={{ borderCollapse: 'collapse' }}>
            <thead>
              <tr className="dv-muted text-left">
                {['Saat', 'TA', 'Nabız', 'SpO₂', 'SS', 'Ateş', 'KŞ', ''].map((h) => (
                  <th key={h} className="py-1 pr-3 font-extrabold text-[12px]">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((v) => (
                <tr key={v.id} style={{ borderTop: '1px solid var(--dv-line)' }}>
                  <td className="py-1.5 pr-3 font-bold">{fmtDateTime(v.taken_at)}</td>
                  <td className="pr-3">{v.sbp || v.dbp ? `${v.sbp ?? '?'}/${v.dbp ?? '?'}` : ''}</td>
                  <td className="pr-3">{v.hr ?? ''}</td>
                  <td className="pr-3">{v.spo2 ?? ''}</td>
                  <td className="pr-3">{v.rr ?? ''}</td>
                  <td className="pr-3">{v.temp ?? ''}</td>
                  <td className="pr-3">{v.glucose ?? ''}</td>
                  <td className="text-right dv-noprint">
                    <button
                      type="button"
                      className="dv-icon-btn"
                      style={{ width: 32, height: 32 }}
                      aria-label={`${fmtClock(v.taken_at)} ölçümünü sil`}
                      onClick={async () => {
                        if (!window.confirm('Bu ölçüm silinsin mi?')) return
                        try {
                          await mutate(ws, 'devir_delete_vitals', { p_vitals_id: v.id }, { patientId: v.patient_id })
                        } catch (e) {
                          toast(e.message, { tone: 'error' })
                        }
                      }}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {vitals.length > 6 && (
            <Button size="sm" variant="ghost" onClick={() => setAll((a) => !a)}>
              {all ? 'Daha az göster' : `Tümünü göster (${vitals.length})`}
            </Button>
          )}
        </div>
      )}
    </>
  )
}

// ------------------------------------------------------------ kronik hastalık seçici
function ComorbidityPicker({ value, onChange }) {
  const [custom, setCustom] = useState('')
  const extras = value.filter((v) => !COMORBIDITY_CHIPS.includes(v))
  const toggle = (c) => onChange(value.includes(c) ? value.filter((x) => x !== c) : [...value, c])
  return (
    <>
      <div className="dv-chips">
        {[...COMORBIDITY_CHIPS, ...extras].map((c) => (
          <Chip key={c} pressed={value.includes(c)} onClick={() => toggle(c)}>
            {c}
          </Chip>
        ))}
      </div>
      <form
        className="flex gap-2 mt-2"
        onSubmit={(e) => {
          e.preventDefault()
          const v = custom.trim()
          if (v && !value.includes(v)) onChange([...value, v])
          setCustom('')
        }}
      >
        <input className="dv-input" placeholder="Listede olmayan hastalık" value={custom} maxLength={60} onChange={(e) => setCustom(e.target.value)} />
        <Button type="submit" disabled={!custom.trim()}>
          Ekle
        </Button>
      </form>
    </>
  )
}

// ------------------------------------------------------------ not ve zaman çizelgesi
function NoteComposer({ ws, patientId }) {
  const toast = useToast()
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="mb-4 dv-noprint"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!body.trim()) return
        setBusy(true)
        try {
          await mutate(ws, 'devir_add_note', { p_patient_id: patientId, p_body: body.trim() }, { patientId })
          setBody('')
        } catch (err) {
          toast(err.message, { tone: 'error' })
        } finally {
          setBusy(false)
        }
      }}
    >
      <textarea
        className="dv-input"
        rows={2}
        style={{ overflow: 'auto' }}
        placeholder="Kısa not: kim, ne söyledi, ne oldu…"
        value={body}
        maxLength={4000}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="flex justify-end mt-2">
        <Button type="submit" size="sm" variant="primary" disabled={busy || !body.trim()}>
          Not ekle
        </Button>
      </div>
    </form>
  )
}

function Timeline({ ws, data, meId, isAdmin }) {
  const toast = useToast()
  const entries = useMemo(() => {
    const list = []
    ;(data.notes || []).forEach((n) => list.push({ kind: 'note', at: n.created_at, n }))
    ;(data.events || []).forEach((e) => list.push({ kind: 'event', at: e.created_at, e }))
    return list.sort((a, b) => new Date(b.at) - new Date(a.at))
  }, [data])
  const stays = data.stays || []
  return (
    <>
      {stays.length > 0 && (
        <p className="text-[14px] mb-3">
          <span className="font-extrabold">Yataklar: </span>
          {stays
            .map((s) => `${s.bed_label} ${fmtClock(s.started_at)}–${s.ended_at ? fmtClock(s.ended_at) : 'şimdi'}`)
            .join(', ')}
        </p>
      )}
      <ol className="relative" style={{ borderLeft: '2px solid var(--dv-line)', marginLeft: 6 }}>
        {entries.map((x) =>
          x.kind === 'note' ? (
            <li key={`n${x.n.id}`} className="pl-4 pb-3 relative">
              <span className="absolute rounded-full" style={{ left: -7, top: 6, width: 12, height: 12, background: 'var(--dv-ink)' }} />
              <div className="dv-card px-3 py-2">
                <p className="whitespace-pre-wrap text-[15px]">{x.n.body}</p>
                <p className="text-[12px] dv-muted mt-1 flex items-center gap-2">
                  {x.n.author_name}, {fmtDateTime(x.n.created_at)}
                  {(x.n.author_member_id === meId || isAdmin) && (
                    <button
                      type="button"
                      className="underline bg-transparent border-0 p-0 cursor-pointer dv-muted text-[12px] font-bold"
                      onClick={async () => {
                        if (!window.confirm('Not silinsin mi?')) return
                        try {
                          await mutate(ws, 'devir_delete_note', { p_note_id: x.n.id }, { patientId: x.n.patient_id })
                        } catch (e) {
                          toast(e.message, { tone: 'error' })
                        }
                      }}
                    >
                      sil
                    </button>
                  )}
                </p>
              </div>
            </li>
          ) : (
            <li key={`e${x.e.id}`} className="pl-4 pb-2.5 relative">
              <span
                className="absolute rounded-full"
                style={{ left: -5, top: 7, width: 8, height: 8, background: 'var(--dv-line-strong)' }}
              />
              <p className="text-[14px]" style={{ color: 'var(--dv-ink-2)' }}>
                {describeEvent(x.e)}
              </p>
              <p className="text-[12px] dv-muted">
                {x.e.actor_name || 'Biri'}, {fmtDateTime(x.e.created_at)}
              </p>
            </li>
          )
        )}
      </ol>
    </>
  )
}

// ------------------------------------------------------------ küçük pencereler
function IdentitySheet({ open, onClose, patient, onSave }) {
  const [f, setF] = useState({ initials: '', age: '', sex: '', arrived: '' })
  const [err, setErr] = useState(null)
  useEffect(() => {
    if (!open) return
    const d = new Date(patient.arrived_at)
    setF({
      initials: patient.initials || '',
      age: patient.age ?? '',
      sex: patient.sex || '',
      arrived: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    })
    setErr(null)
  }, [open, patient])
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Kimlik ve geliş"
      footer={
        <Button
          variant="primary"
          block
          onClick={() => {
            const problem = initialsProblem(f.initials)
            if (problem) return setErr(problem)
            const age = f.age === '' ? null : Number(f.age)
            if (age !== null && (!Number.isInteger(age) || age < 0 || age > 130)) return setErr('Yaş 0–130 olmalı.')
            const d = new Date(patient.arrived_at)
            const [h, m] = (f.arrived || '').split(':').map(Number)
            if (Number.isFinite(h) && Number.isFinite(m)) d.setHours(h, m, 0, 0)
            onSave({ initials: trUpper(f.initials.trim()), age, sex: f.sex || null, arrived_at: d.toISOString() })
            onClose()
          }}
        >
          Kaydet
        </Button>
      }
    >
      <div className="grid grid-cols-3 gap-2">
        <Field label="Baş harfler">
          <input className="dv-input" value={f.initials} maxLength={8} onChange={(e) => setF({ ...f, initials: trUpper(e.target.value) })} />
        </Field>
        <Field label="Yaş">
          <input className="dv-input" inputMode="numeric" value={f.age} onChange={(e) => setF({ ...f, age: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <Field label="Cinsiyet">
          <Seg
            label="Cinsiyet"
            options={[
              ['E', 'E'],
              ['K', 'K'],
            ]}
            value={f.sex}
            onChange={(v) => setF({ ...f, sex: f.sex === v ? '' : v })}
          />
        </Field>
      </div>
      <Field label="Geliş saati" help="Gece yarısını geçen kayıtlarda tarih korunur, yalnızca saat değişir.">
        <input type="time" className="dv-input" style={{ width: 130 }} value={f.arrived} onChange={(e) => setF({ ...f, arrived: e.target.value })} />
      </Field>
      {err && <p className="dv-warn">{err}</p>}
    </Sheet>
  )
}

function ReopenSheet({ open, onClose, ws, board, patient }) {
  const toast = useToast()
  const [bed, setBed] = useState(null)
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Kaydı yeniden aç"
      footer={
        <Button
          variant="primary"
          block
          onClick={async () => {
            try {
              await mutate(ws, 'devir_reopen', { p_patient_id: patient.id, p_bed_id: bed }, { patientId: patient.id })
              onClose()
              toast('Kayıt yeniden açıldı')
            } catch (e) {
              toast(e.message, { tone: 'error' })
            }
          }}
        >
          {bed ? 'Bu yatağa geri al' : 'Yataksız olarak aç'}
        </Button>
      }
    >
      <BedPicker data={board} value={bed} onChange={setBed} mode="admit" />
      <Chip pressed={!bed} onClick={() => setBed(null)}>
        Yatak bekliyor
      </Chip>
    </Sheet>
  )
}

export function PearlSheet({ open, onClose, ws, context }) {
  const toast = useToast()
  const [body, setBody] = useState('')
  const [ctx, setCtx] = useState('')
  useEffect(() => {
    if (open) {
      setBody('')
      setCtx(context ? `${context} vakası` : '')
    }
  }, [open, context])
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Öğrenme notu"
      footer={
        <Button
          variant="primary"
          block
          disabled={!body.trim()}
          onClick={async () => {
            try {
              await call(ws, 'devir_add_pearl', { p_body: body.trim(), p_context: ctx.trim() })
              onClose()
              toast('Öğrenme notu eklendi')
            } catch (e) {
              toast(e.message, { tone: 'error' })
            }
          }}
        >
          Kaydet
        </Button>
      }
    >
      <p className="dv-help mb-3">
        Öğrenme notları hasta kaydından bağımsızdır ve saklama süresiyle silinmez. Hastayı tanıtacak bilgi yazmayın.
      </p>
      <Field label="Ne öğrendin?">
        <textarea className="dv-input" rows={4} style={{ overflow: 'auto' }} value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} />
      </Field>
      <Field label="Bağlam (isteğe bağlı)">
        <input className="dv-input" value={ctx} maxLength={120} onChange={(e) => setCtx(e.target.value)} />
      </Field>
    </Sheet>
  )
}
