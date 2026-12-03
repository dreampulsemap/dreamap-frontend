// Devir — hasta dosyası sayfası.
import { useRouter } from 'next/router'
import WorkspaceLayout, { useWsParam } from '@/components/devir/WorkspaceLayout'
import PatientDetail from '@/components/devir/PatientDetail'
import { useWorkspace } from '@/lib/devir/store'
import { personLine } from '@/lib/devir/format'

export default function PatientPage() {
  const router = useRouter()
  const ws = useWsParam()
  const pid = router.isReady ? String(router.query.id || '') : null
  const snap = useWorkspace(ws)
  const p = (snap.data?.patients || []).find((x) => x.id === pid)
  const title = p ? `${p.bed_id ? `${p.bed_label} ` : ''}${personLine(p)}` : 'Hasta dosyası'
  return (
    <WorkspaceLayout ws={ws} tab="pano" back={ws ? `/devir/${ws}` : '/devir'} title={title}>
      {(s) => (pid ? <PatientDetail key={pid} ws={ws} pid={pid} board={s.data} /> : null)}
    </WorkspaceLayout>
  )
}
