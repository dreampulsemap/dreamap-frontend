// Devir — bekleyen işler: tüm hastaların tetkik, konsültasyon ve görevleri
// saatine göre. Gecikenler en üstte.
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Check, FlaskConical, ListChecks, Stethoscope } from 'lucide-react'
import WorkspaceLayout, { useWsParam } from '@/components/devir/WorkspaceLayout'
import { Chip, Empty, useNow } from '@/components/devir/ui'
import { useToast } from '@/components/devir/Shell'
import { mutate } from '@/lib/devir/store'
import { fmtClock, fmtSince, itemDue, memberName } from '@/lib/devir/format'

const ICON = { test: FlaskConical, consult: Stethoscope, task: ListChecks }
const KIND_SHORT = { test: 'Tetkik', consult: 'Kons.', task: 'Görev' }

function Row({ ws, item, patient, members, now, first }) {
  const toast = useToast()
  const Icon = ICON[item.kind]
  const due = itemDue(item, now)
  const done = item.status === 'done'
  const assignee = memberName(members, item.assignee_member_id)
  return (
    <li className="flex items-start gap-3 px-3 py-2.5" style={first ? undefined : { borderTop: '1px solid var(--dv-line)' }}>
      <button
        type="button"
        aria-label={done ? `${item.title}: bekliyor yap` : `${item.title}: tamamlandı yap`}
        onClick={async () => {
          try {
            await mutate(ws, 'devir_update_item', { p_item_id: item.id, p_patch: { status: done ? 'pending' : 'done' } }, { patientId: item.patient_id })
            if (!done && item.kind !== 'task') toast('Sonucu hasta dosyasına yazabilirsiniz')
          } catch (e) {
            toast(e.message, { tone: 'error' })
          }
        }}
        className="flex items-center justify-center rounded-md flex-shrink-0"
        style={{
          width: 30,
          height: 30,
          border: `2px solid ${done ? 'var(--dv-ok)' : due === 'overdue' ? 'var(--dv-critical)' : 'var(--dv-line-strong)'}`,
          background: done ? 'var(--dv-ok)' : 'transparent',
          color: '#fff',
          cursor: 'pointer',
        }}
      >
        {done && <Check size={18} aria-hidden="true" />}
      </button>
      <Link href={`/devir/${ws}/hasta/${item.patient_id}`} className="min-w-0 flex-1" style={{ textDecoration: 'none', color: 'var(--dv-ink)' }}>
        <span className="flex items-center gap-1.5">
          <Icon size={15} className="dv-muted flex-shrink-0" aria-label={KIND_SHORT[item.kind]} />
          <span className={`font-extrabold ${done ? 'dv-muted line-through' : ''}`}>{item.title}</span>
        </span>
        <span className="block text-[14px]">
          <span className="font-extrabold">{patient ? `${patient.bed_id ? patient.bed_label : 'Yataksız'} ${patient.initials}` : ''}</span>
          {patient?.complaint ? <span className="dv-muted">, {patient.complaint}</span> : null}
        </span>
        <span className="block text-[13px] dv-muted">
          {done ? `Tamamlandı ${fmtClock(item.done_at)}${item.done_by_name ? `, ${item.done_by_name}` : ''}` : `İstendi ${fmtSince(item.created_at, now)}`}
          {assignee ? `, ${assignee}` : ''}
          {item.result ? `: ${item.result}` : ''}
        </span>
      </Link>
      {item.due_at && !done && (
        <span
          className="text-[15px] font-extrabold flex-shrink-0"
          style={{ color: due === 'overdue' ? 'var(--dv-critical)' : due === 'soon' ? 'var(--dv-watch)' : 'var(--dv-ink-2)' }}
        >
          {fmtClock(item.due_at)}
        </span>
      )}
    </li>
  )
}

function Tasks({ ws, data }) {
  const now = useNow(30000)
  const [scope, setScope] = useState('pending')
  const meId = data.me.id
  const patients = useMemo(() => new Map(data.patients.map((p) => [p.id, p])), [data.patients])

  const groups = useMemo(() => {
    const items = (data.items || []).filter((i) => {
      if (scope === 'done') return i.status === 'done' && now - new Date(i.done_at).getTime() < 12 * 3600000
      if (i.status !== 'pending') return false
      if (scope === 'mine') {
        const p = patients.get(i.patient_id)
        return i.assignee_member_id === meId || (!i.assignee_member_id && p?.responsible_member_id === meId)
      }
      return true
    })
    if (scope === 'done') {
      return [['Son 12 saatte tamamlananlar', items.sort((a, b) => new Date(b.done_at) - new Date(a.done_at))]]
    }
    const byDue = (a, b) => new Date(a.due_at) - new Date(b.due_at)
    const overdue = items.filter((i) => itemDue(i, now) === 'overdue').sort(byDue)
    const soon = items.filter((i) => itemDue(i, now) === 'soon').sort(byDue)
    const later = items.filter((i) => itemDue(i, now) === 'later').sort(byDue)
    const undated = items.filter((i) => !i.due_at).sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    return [
      ['Gecikmiş', overdue],
      ['Bir saat içinde', soon],
      ['Saati belli', later],
      ['Saatsiz (en eskisi üstte)', undated],
    ].filter(([, list]) => list.length)
  }, [data.items, scope, now, meId, patients])

  const count = groups.reduce((n, [, l]) => n + l.length, 0)

  return (
    <>
      <h1 className="sr-only">Bekleyen işler</h1>
      <div className="dv-scroll-x pb-1">
        <Chip pressed={scope === 'pending'} onClick={() => setScope('pending')}>
          Tümü
        </Chip>
        <Chip pressed={scope === 'mine'} onClick={() => setScope('mine')}>
          Bana düşenler
        </Chip>
        <Chip pressed={scope === 'done'} onClick={() => setScope('done')}>
          Tamamlananlar
        </Chip>
      </div>
      {count === 0 && (
        <Empty title={scope === 'done' ? 'Son 12 saatte tamamlanan iş yok' : 'Bekleyen iş yok'}>
          {scope === 'done' ? null : 'Hasta dosyasından tetkik, konsültasyon veya görev eklediğinizde burada saatine göre sıralanır.'}
        </Empty>
      )}
      {groups.map(([title, list]) => (
        <section key={title} className="mt-4">
          <h2 className="dv-h3 mb-1.5" style={title === 'Gecikmiş' ? { color: 'var(--dv-critical)' } : undefined}>
            {title} <span className="dv-muted">{list.length}</span>
          </h2>
          <ul className="dv-card overflow-hidden" style={{ paddingTop: 0 }}>
            {list.map((i, n) => (
              <Row key={i.id} ws={ws} item={i} patient={patients.get(i.patient_id)} members={data.members} now={now} first={n === 0} />
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}

export default function TasksPage() {
  const ws = useWsParam()
  return (
    <WorkspaceLayout ws={ws} tab="isler" title="Bekleyen işler">
      {(snap) => <Tasks ws={ws} data={snap.data} />}
    </WorkspaceLayout>
  )
}
