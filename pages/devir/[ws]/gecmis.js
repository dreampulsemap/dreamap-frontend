// Devir — geçmiş: çıkışlar (saklama süresi içinde), yatak geçmişi, hareketler.
import Link from 'next/link'
import { useMemo, useState } from 'react'
import WorkspaceLayout, { useWsParam } from '@/components/devir/WorkspaceLayout'
import { Chip, Empty, ErrorBox, Loading, Seg, ZoneDot } from '@/components/devir/ui'
import { useRemote } from '@/lib/devir/store'
import { OUTCOME, ageSex, describeEvent, fmtClock, fmtDateTime, fmtDay, fmtDuration } from '@/lib/devir/format'

const END = { move: 'taşındı', discharge: 'çıkış', unbed: 'yataktan alındı' }

function byDay(list, key) {
  const out = []
  list.forEach((x) => {
    const d = fmtDay(x[key])
    const last = out[out.length - 1]
    if (last && last[0] === d) last[1].push(x)
    else out.push([d, [x]])
  })
  return out
}

function median(nums) {
  if (!nums.length) return null
  const s = [...nums].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

function Discharges({ ws, board }) {
  const r = useRemote(ws, 'devir_history', {})
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const all = r.data?.discharged || []
    const n = q.trim().toLocaleLowerCase('tr-TR')
    return n ? all.filter((p) => [p.initials, p.complaint, p.assessment, p.bed_label].join(' ').toLocaleLowerCase('tr-TR').includes(n)) : all
  }, [r.data, q])

  const stats = useMemo(() => {
    const all = r.data?.discharged || []
    const since = Date.now() - 24 * 3600000
    const day = all.filter((p) => new Date(p.discharged_at).getTime() >= since)
    const counts = {}
    day.forEach((p) => (counts[p.outcome] = (counts[p.outcome] || 0) + 1))
    const los = median(day.map((p) => new Date(p.discharged_at) - new Date(p.arrived_at)))
    const admitted = [...all, ...(board.patients || [])].filter((p) => new Date(p.created_at).getTime() >= since).length
    return { day: day.length, counts, los, admitted }
  }, [r.data, board.patients])

  if (r.loading && !r.data) return <Loading />
  if (r.error && !r.data) return <ErrorBox error={r.error} onRetry={r.reload} />
  const days = Math.round((r.data?.retention_hours || 168) / 24)

  return (
    <>
      <div className="dv-card p-3 mt-3">
        <p className="font-extrabold">Son 24 saat</p>
        <p className="text-[15px] mt-1">
          {stats.admitted} kayıt açıldı, {stats.day} çıkış
          {stats.los !== null ? `, ortanca kalış ${fmtDuration(stats.los)}` : ''}.
        </p>
        {stats.day > 0 && (
          <p className="text-[14px] dv-muted mt-0.5">
            {Object.entries(stats.counts)
              .sort((a, b) => b[1] - a[1])
              .map(([k, n]) => `${OUTCOME[k] || k} ${n}`)
              .join(', ')}
          </p>
        )}
      </div>
      <p className="dv-help mt-2">Çıkışı verilen kayıtlar {days} gün sonra kalıcı olarak silinir.</p>
      <input
        className="dv-input mt-3"
        type="search"
        placeholder="Baş harf, şikayet, tanı, yatak…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {list.length === 0 && <Empty title={q ? 'Eşleşen kayıt yok' : 'Henüz çıkış yok'} />}
      {byDay(list, 'discharged_at').map(([day, items]) => (
        <section key={day} className="mt-4">
          <h2 className="dv-h3 mb-1.5">{day}</h2>
          <ul className="grid gap-2">
            {items.map((p) => (
              <li key={p.id}>
                <Link href={`/devir/${ws}/hasta/${p.id}`} className="dv-card flex gap-3 p-3" style={{ textDecoration: 'none', color: 'var(--dv-ink)' }}>
                  <span className="w-12 flex-shrink-0">
                    <span className="flex items-center gap-1.5 font-extrabold text-[17px]">
                      <ZoneDot color={p.area_color} />
                      {p.bed_label || '—'}
                    </span>
                    <span className="text-[13px] dv-muted font-bold">{fmtClock(p.discharged_at)}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="font-extrabold">{p.initials}</span> <span className="dv-muted font-bold">{ageSex(p)}</span>
                    <span className="dv-tag ml-2">{OUTCOME[p.outcome] || 'Çıkış'}</span>
                    <span className="block text-[14px] truncate">
                      {p.complaint}
                      {p.assessment ? `, ${p.assessment}` : ''}
                    </span>
                    <span className="block text-[13px] dv-muted">
                      Kalış {fmtDuration(new Date(p.discharged_at) - new Date(p.arrived_at))}
                      {p.outcome_note ? `, ${p.outcome_note}` : ''}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}

function BedHistory({ ws, board }) {
  const areas = [...board.areas].sort((a, b) => a.sort_order - b.sort_order)
  const [bedId, setBedId] = useState(() => board.beds[0]?.id || null)
  const r = useRemote(ws, 'devir_bed_history', { p_bed_id: bedId }, { enabled: !!bedId })
  const bed = board.beds.find((b) => b.id === bedId)
  return (
    <>
      {areas.map((a) => (
        <div key={a.id} className="mt-3">
          <p className="flex items-center gap-2 font-extrabold text-[14px] mb-1.5">
            <ZoneDot color={a.color} />
            {a.name}
          </p>
          <div className="dv-chips">
            {board.beds
              .filter((b) => b.area_id === a.id)
              .sort((x, y) => x.sort_order - y.sort_order)
              .map((b) => (
                <Chip key={b.id} pressed={b.id === bedId} onClick={() => setBedId(b.id)}>
                  {b.label}
                </Chip>
              ))}
          </div>
        </div>
      ))}
      {bed && <h2 className="dv-h2 mt-5 mb-2">{bed.label} yatağında yatanlar</h2>}
      {r.loading && !r.data && <Loading />}
      {r.error && <ErrorBox error={r.error} onRetry={r.reload} />}
      {r.data && r.data.length === 0 && <Empty title="Bu yatakta kayıt yok">Saklama süresi içindeki kayıtlar görünür.</Empty>}
      {r.data && r.data.length > 0 && (
        <ol className="grid gap-2">
          {r.data.map((s, n) => (
            <li key={`${s.patient_id}-${n}`}>
              <Link href={`/devir/${ws}/hasta/${s.patient_id}`} className="dv-card block p-3" style={{ textDecoration: 'none', color: 'var(--dv-ink)' }}>
                <span className="font-extrabold">{s.initials}</span> <span className="dv-muted font-bold">{ageSex(s)}</span>
                <span className="block text-[14px]">{s.complaint || '—'}</span>
                <span className="block text-[13px] dv-muted">
                  {fmtDateTime(s.started_at)} – {s.ended_at ? `${fmtDateTime(s.ended_at)} (${END[s.end_reason] || 'bitti'})` : 'şu an burada'}
                  {s.status === 'discharged' && s.outcome ? `, ${OUTCOME[s.outcome]}` : ''}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

function Activity({ ws }) {
  const r = useRemote(ws, 'devir_activity', { p_limit: 200 })
  if (r.loading && !r.data) return <Loading />
  if (r.error && !r.data) return <ErrorBox error={r.error} onRetry={r.reload} />
  if (!r.data?.length) return <Empty title="Henüz hareket yok" />
  return byDay(r.data, 'created_at').map(([day, list]) => (
    <section key={day} className="mt-4">
      <h2 className="dv-h3 mb-1">{day}</h2>
      <ul>
        {list.map((e) => {
          const body = (
            <>
              <span className="font-bold text-[15px]">
                {e.patient_id && e.initials ? `${e.bed_label || ''} ${e.initials}: ` : ''}
                {describeEvent(e)}
              </span>
              <span className="block text-[13px] dv-muted">
                {e.actor_name || 'Biri'}, {fmtClock(e.created_at)}
              </span>
            </>
          )
          return (
            <li key={e.id} className="py-2" style={{ borderTop: '1px solid var(--dv-line)' }}>
              {e.patient_id && e.initials ? (
                <Link href={`/devir/${ws}/hasta/${e.patient_id}`} style={{ textDecoration: 'none', color: 'var(--dv-ink)' }}>
                  {body}
                </Link>
              ) : (
                body
              )}
            </li>
          )
        })}
      </ul>
    </section>
  ))
}

function History({ ws, board }) {
  const [tab, setTab] = useState('cikis')
  return (
    <>
      <h1 className="sr-only">Geçmiş</h1>
      <Seg
        label="Geçmiş türü"
        options={[
          ['cikis', 'Çıkışlar'],
          ['yatak', 'Yataklar'],
          ['hareket', 'Hareketler'],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'cikis' && <Discharges ws={ws} board={board} />}
      {tab === 'yatak' && <BedHistory ws={ws} board={board} />}
      {tab === 'hareket' && <Activity ws={ws} />}
    </>
  )
}

export default function HistoryPage() {
  const ws = useWsParam()
  return (
    <WorkspaceLayout ws={ws} tab="gecmis" title="Geçmiş">
      {(snap) => <History ws={ws} board={snap.data} />}
    </WorkspaceLayout>
  )
}
