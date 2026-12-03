// Devir — panodaki yatak kartı. Varsayılan hali sessiz; yalnızca istisnalar
// (kritik/dikkat, gecikmiş iş, alerji, uzun kalış) göze batar.
import Link from 'next/link'
import { FlaskConical, ListChecks, Plus, Stethoscope } from 'lucide-react'
import { Avatar, SevBadge } from './ui'
import { DISPOSITION_SHORT, ageSex, fmtDuration, itemDue, losLevel, memberName } from '@/lib/devir/format'

export function hasAllergy(p) {
  const a = String(p.allergies || '').trim().toLocaleLowerCase('tr-TR')
  return !!a && !['yok', 'bilinen alerji yok', 'bilinmiyor', '-'].includes(a)
}

export function pendingSummary(items, now) {
  const pending = (items || []).filter((i) => i.status === 'pending')
  const due = (kindList) => {
    let worst = null
    pending
      .filter((i) => kindList.includes(i.kind))
      .forEach((i) => {
        const d = itemDue(i, now)
        if (d === 'overdue') worst = 'overdue'
        else if (d === 'soon' && worst !== 'overdue') worst = 'soon'
      })
    return worst
  }
  return {
    tests: pending.filter((i) => i.kind === 'test').length,
    consults: pending.filter((i) => i.kind === 'consult').length,
    tasks: pending.filter((i) => i.kind === 'task').length,
    testDue: due(['test']),
    consultDue: due(['consult']),
    taskDue: due(['task']),
  }
}

export default function BedCard({ ws, bed, patient: p, items, members, meId, color, now, onAdmit }) {
  if (!p) {
    return (
      <button
        type="button"
        className="dv-bed dv-bed-empty"
        style={{ '--zone': `var(--dv-zone-${color || 'gray'})` }}
        onClick={() => onAdmit(bed)}
        aria-label={`${bed.label} boş. Hasta ekle`}
      >
        <span className="dv-bed-label dv-muted">{bed.label}</span>
        <span className="flex items-center justify-between w-full text-[14px] dv-muted font-bold">
          Boş
          <Plus size={18} aria-hidden="true" />
        </span>
      </button>
    )
  }
  const s = pendingSummary(items, now)
  const los = now - new Date(p.arrived_at).getTime()
  const resp = memberName(members, p.responsible_member_id)
  const flags = p.flags || []
  const tags = []
  if (hasAllergy(p)) tags.push(['Alerji', true])
  if (flags.includes('Antikoagülan')) tags.push(['Antikoag.', false])
  if (flags.includes('İzolasyon')) tags.push(['İzolasyon', true])
  const otherFlags = flags.filter((f) => f !== 'Antikoagülan' && f !== 'İzolasyon').length
  const label = bed ? bed.label : 'Yatak bekliyor'

  return (
    <Link
      href={`/devir/${ws}/hasta/${p.id}`}
      className="dv-bed"
      data-sev={p.severity}
      style={{ '--zone': `var(--dv-zone-${color || 'gray'})` }}
    >
      <span className="flex items-start justify-between gap-1">
        <span className="dv-bed-label">{bed ? label : <span className="text-[17px]">{label}</span>}</span>
        <span className="dv-los text-[13px] dv-muted text-right leading-tight" data-l={losLevel(p.arrived_at, now)}>
          {fmtDuration(los)}
        </span>
      </span>
      <span className="flex items-center gap-1.5 flex-wrap">
        <span className="font-extrabold text-[16px]">{p.initials}</span>
        <span className="text-[15px] dv-muted font-bold">{ageSex(p)}</span>
        <SevBadge severity={p.severity} />
      </span>
      <span className="text-[14px] leading-snug line-clamp-2" style={{ color: 'var(--dv-ink-2)' }}>
        {p.complaint || <span className="dv-muted">Şikayet yazılmadı</span>}
      </span>
      {(tags.length > 0 || otherFlags > 0 || (p.disposition && p.disposition !== 'pending')) && (
        <span className="flex flex-wrap gap-1 mt-0.5">
          {tags.map(([t, alert]) => (
            <span key={t} className={`dv-tag ${alert ? 'dv-tag-alert' : ''}`}>
              {t}
            </span>
          ))}
          {otherFlags > 0 && <span className="dv-tag">+{otherFlags}</span>}
          {p.disposition && p.disposition !== 'pending' && (
            <span className="dv-tag">{DISPOSITION_SHORT[p.disposition]}</span>
          )}
        </span>
      )}
      <span className="flex items-center gap-2.5 mt-auto pt-1">
        {s.tests > 0 && (
          <span className="dv-count" data-due={s.testDue || undefined} title={`${s.tests} bekleyen tetkik`}>
            <FlaskConical size={15} aria-hidden="true" />
            {s.tests}
          </span>
        )}
        {s.consults > 0 && (
          <span className="dv-count" data-due={s.consultDue || undefined} title={`${s.consults} bekleyen konsültasyon`}>
            <Stethoscope size={15} aria-hidden="true" />
            {s.consults}
          </span>
        )}
        {s.tasks > 0 && (
          <span className="dv-count" data-due={s.taskDue || undefined} title={`${s.tasks} bekleyen görev`}>
            <ListChecks size={15} aria-hidden="true" />
            {s.tasks}
          </span>
        )}
        <span className="ml-auto">
          {resp ? (
            <Avatar name={resp} me={p.responsible_member_id === meId} title={`Sorumlu: ${resp}`} />
          ) : (
            <span className="text-[12px] dv-muted font-bold">Sorumlu yok</span>
          )}
        </span>
      </span>
    </Link>
  )
}
