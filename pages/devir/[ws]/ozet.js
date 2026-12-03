// Devir — nöbet devri özeti (I-PASS düzeni): her hasta için durum, özet,
// bekleyenler, plan ve "dikkat/eğer-ise". Alanı topluca devralma, kopyalama, yazdırma.
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Copy, Printer } from 'lucide-react'
import WorkspaceLayout, { useWsParam } from '@/components/devir/WorkspaceLayout'
import { AssignSheet } from '@/components/devir/sheets'
import { Avatar, Button, Chip, Empty, SevBadge, ZoneDot, useNow } from '@/components/devir/ui'
import { useToast } from '@/components/devir/Shell'
import { hasAllergy } from '@/components/devir/BedCard'
import { mutate } from '@/lib/devir/store'
import {
  DISPOSITION,
  ageSex,
  copyText,
  fmtClock,
  fmtDuration,
  handoverText,
  itemDue,
  losLevel,
  memberName,
  vitalsLine,
} from '@/lib/devir/format'

function PatientBlock({ ws, p, items, vital, members, meId, now, onTake }) {
  const pending = items.filter((i) => i.status === 'pending')
  const results = items.filter((i) => i.status === 'done' && i.kind !== 'task' && (i.result || i.flagged))
  const resp = memberName(members, p.responsible_member_id)
  return (
    <article className="dv-card p-3 dv-print-block" style={{ borderColor: p.severity === 'critical' ? 'var(--dv-critical)' : undefined }}>
      <header className="flex items-start gap-2">
        <Link href={`/devir/${ws}/hasta/${p.id}`} className="flex items-baseline gap-2 min-w-0 flex-1 no-underline" style={{ textDecoration: 'none' }}>
          <span className="text-[22px] font-extrabold leading-none">{p.bed_id ? p.bed_label : 'Yataksız'}</span>
          <span className="text-[17px] font-extrabold">{p.initials}</span>
          <span className="font-bold dv-muted">{ageSex(p)}</span>
        </Link>
        <SevBadge severity={p.severity} />
        <span className="dv-los text-[13px] dv-muted font-bold" data-l={losLevel(p.arrived_at, now)}>
          {fmtDuration(now - new Date(p.arrived_at).getTime())}
        </span>
      </header>
      <dl className="mt-2 text-[15px] leading-snug grid gap-1" style={{ gridTemplateColumns: 'auto 1fr', columnGap: 10 }}>
        <dt className="dv-muted font-bold">Özet</dt>
        <dd>
          {p.complaint || '—'}
          {p.assessment ? <span className="font-bold">, {p.assessment}</span> : null}
          {(p.comorbidities || []).length > 0 && <span className="dv-muted"> ({p.comorbidities.join(', ')})</span>}
        </dd>
        {(hasAllergy(p) || (p.flags || []).length > 0) && (
          <>
            <dt className="dv-muted font-bold">Uyarı</dt>
            <dd style={{ color: 'var(--dv-critical)', fontWeight: 700 }}>
              {[hasAllergy(p) ? `Alerji: ${p.allergies}` : null, ...(p.flags || [])].filter(Boolean).join(', ')}
            </dd>
          </>
        )}
        {vital && (
          <>
            <dt className="dv-muted font-bold">Vital</dt>
            <dd>
              {vitalsLine(vital)} <span className="dv-muted">({fmtClock(vital.taken_at)})</span>
            </dd>
          </>
        )}
        {results.length > 0 && (
          <>
            <dt className="dv-muted font-bold">Sonuç</dt>
            <dd>
              {results.map((i, n) => (
                <span key={i.id} style={i.flagged ? { color: 'var(--dv-critical)', fontWeight: 700 } : undefined}>
                  {n > 0 ? '; ' : ''}
                  {i.title}
                  {i.result ? `: ${i.result}` : ''}
                </span>
              ))}
            </dd>
          </>
        )}
        <dt className="dv-muted font-bold">Bekleyen</dt>
        <dd>
          {pending.length === 0
            ? '—'
            : pending.map((i, n) => {
                const d = itemDue(i, now)
                return (
                  <span key={i.id} style={d === 'overdue' ? { color: 'var(--dv-critical)', fontWeight: 800 } : undefined}>
                    {n > 0 ? ', ' : ''}
                    {i.title}
                    {i.kind === 'consult' ? ' kons.' : ''}
                    {i.due_at ? ` (${fmtClock(i.due_at)})` : ''}
                  </span>
                )
              })}
        </dd>
        {p.plan && (
          <>
            <dt className="dv-muted font-bold">Plan</dt>
            <dd className="whitespace-pre-wrap">{p.plan}</dd>
          </>
        )}
        {p.watch_for && (
          <>
            <dt className="font-bold" style={{ color: 'var(--dv-watch)' }}>
              Dikkat
            </dt>
            <dd className="whitespace-pre-wrap font-bold">{p.watch_for}</dd>
          </>
        )}
        {p.disposition !== 'pending' && (
          <>
            <dt className="dv-muted font-bold">Çıkış</dt>
            <dd>
              {DISPOSITION[p.disposition]}
              {p.disposition_note ? `, ${p.disposition_note}` : ''}
            </dd>
          </>
        )}
      </dl>
      <footer className="flex items-center gap-2 mt-2">
        {resp ? <Avatar name={resp} me={p.responsible_member_id === meId} /> : null}
        <span className="text-[14px] font-bold dv-muted flex-1">{resp ? `Sorumlu: ${resp}` : 'Sorumlu yok'}</span>
        {p.responsible_member_id !== meId && (
          <Button size="sm" className="dv-noprint" onClick={() => onTake([p.id])}>
            Devral
          </Button>
        )}
      </footer>
    </article>
  )
}

function Handover({ ws, data }) {
  const now = useNow(30000)
  const toast = useToast()
  const [scope, setScope] = useState('all')
  const [assign, setAssign] = useState(null)
  const meId = data.me.id

  const groups = useMemo(() => {
    const itemsBy = new Map()
    ;(data.items || []).forEach((i) => {
      if (!itemsBy.has(i.patient_id)) itemsBy.set(i.patient_id, [])
      itemsBy.get(i.patient_id).push(i)
    })
    const vitals = new Map((data.last_vitals || []).map((v) => [v.patient_id, v]))
    const bedOrder = new Map(data.beds.map((b) => [b.id, b]))
    const keep = (p) => (scope === 'mine' ? p.responsible_member_id === meId : true)
    const areas = [...data.areas].sort((a, b) => a.sort_order - b.sort_order)
    const out = areas.map((a) => ({
      key: a.id,
      area: a,
      patients: data.patients
        .filter((p) => p.bed_id && bedOrder.get(p.bed_id)?.area_id === a.id && keep(p))
        .sort((x, y) => bedOrder.get(x.bed_id).sort_order - bedOrder.get(y.bed_id).sort_order),
    }))
    const unbedded = data.patients.filter((p) => !p.bed_id && keep(p))
    if (unbedded.length) out.push({ key: 'yok', area: { name: 'Yatak bekleyenler', color: 'gray' }, patients: unbedded })
    return { list: out.filter((g) => g.patients.length && (scope === 'all' || scope === 'mine' || scope === g.key)), itemsBy, vitals }
  }, [data, scope, meId])

  const all = groups.list.flatMap((g) => g.patients)

  async function take(ids, label) {
    if (ids.length > 1 && !window.confirm(`${label || 'Seçili'} ${ids.length} hastayı devralıyorsunuz. Onaylıyor musunuz?`)) return
    try {
      const r = await mutate(ws, 'devir_assign', { p_patient_ids: ids, p_member_id: meId }, { patientId: ids.length === 1 ? ids[0] : null })
      toast(r?.count ? `${r.count} hasta devralındı` : 'Zaten sizdeydi')
    } catch (e) {
      toast(e.message, { tone: 'error' })
    }
  }

  async function copyAll() {
    const head = `${data.workspace.name}, devir ${fmtClock(new Date().toISOString())}`
    const body = all
      .map((p) => handoverText(p, groups.itemsBy.get(p.id) || [], groups.vitals.get(p.id), data.members, now))
      .join('\n\n')
    const ok = await copyText(`${head}\n\n${body}`)
    toast(ok ? `${all.length} hastanın devri kopyalandı` : 'Kopyalanamadı', { tone: ok ? 'info' : 'error' })
  }

  return (
    <>
      <div className="flex items-center justify-end gap-2 flex-wrap dv-noprint">
        <h1 className="sr-only">Devir özeti</h1>
        <Button size="sm" icon={Copy} onClick={copyAll} disabled={!all.length}>
          Kopyala
        </Button>
        <Button size="sm" icon={Printer} onClick={() => window.print()} disabled={!all.length}>
          Yazdır
        </Button>
      </div>
      <p className="hidden print:block font-extrabold text-lg">
        {data.workspace.name}, devir {fmtClock(new Date().toISOString())}
      </p>
      <div className="dv-scroll-x mt-3 pb-1 dv-noprint">
        <Chip pressed={scope === 'all'} onClick={() => setScope('all')}>
          Tümü
        </Chip>
        <Chip pressed={scope === 'mine'} onClick={() => setScope('mine')}>
          Benim hastalarım
        </Chip>
        {data.areas.map((a) => (
          <Chip key={a.id} pressed={scope === a.id} onClick={() => setScope(a.id)}>
            <ZoneDot color={a.color} />
            {a.name}
          </Chip>
        ))}
      </div>

      {all.length === 0 && (
        <Empty title={scope === 'mine' ? 'Sorumlu olduğunuz hasta yok' : 'Devredilecek hasta yok'}>
          {scope === 'mine' ? 'Hastaları devralmak için “Tümü”ne geçin.' : 'Panoya hasta eklendiğinde burada özetlenir.'}
        </Empty>
      )}

      {groups.list.map((g) => (
        <section key={g.key} className="mt-5">
          <div className="dv-zone-head" style={{ margin: '0 0 8px' }}>
            <span className="dv-zone-swatch" style={{ background: `var(--dv-zone-${g.area.color})` }} />
            <h2 className="dv-h2 flex-1">
              {g.area.name} <span className="dv-muted font-bold text-[15px]">{g.patients.length} hasta</span>
            </h2>
            <div className="flex gap-1.5 dv-noprint">
              <Button size="sm" onClick={() => take(g.patients.map((p) => p.id), g.area.name)}>
                Alanı devral
              </Button>
              <Button size="sm" onClick={() => setAssign({ ids: g.patients.map((p) => p.id), title: `${g.area.name}: devret` })}>
                Devret
              </Button>
            </div>
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {g.patients.map((p) => (
              <PatientBlock
                key={p.id}
                ws={ws}
                p={p}
                items={groups.itemsBy.get(p.id) || []}
                vital={groups.vitals.get(p.id)}
                members={data.members}
                meId={meId}
                now={now}
                onTake={(ids) => take(ids)}
              />
            ))}
          </div>
        </section>
      ))}

      <AssignSheet
        open={!!assign}
        onClose={() => setAssign(null)}
        ws={ws}
        data={data}
        patientIds={assign?.ids || []}
        title={assign?.title}
      />
    </>
  )
}

export default function HandoverPage() {
  const ws = useWsParam()
  return (
    <WorkspaceLayout ws={ws} tab="ozet" title="Devir özeti">
      {(snap) => <Handover ws={ws} data={snap.data} />}
    </WorkspaceLayout>
  )
}
