// Devir — öğrenme notları: vakalardan çıkan "inciler". Hasta kaydına bağlı
// değil; saklama süresiyle silinmez, ekibin ortak defteri.
import { useMemo, useState } from 'react'
import { Trash2 } from 'lucide-react'
import WorkspaceLayout, { useWsParam } from '@/components/devir/WorkspaceLayout'
import { Button, Empty, ErrorBox, Field, IconButton, Loading } from '@/components/devir/ui'
import { useToast } from '@/components/devir/Shell'
import { call, useRemote } from '@/lib/devir/store'
import { fmtDateTime, privacyWarning } from '@/lib/devir/format'

function Pearls({ ws, board }) {
  const toast = useToast()
  const r = useRemote(ws, 'devir_pearls', {}, { match: (pl) => !pl.p })
  const [body, setBody] = useState('')
  const [ctx, setCtx] = useState('')
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const meId = board.me.id
  const isAdmin = board.me.role === 'admin'

  const list = useMemo(() => {
    const all = r.data || []
    const n = q.trim().toLocaleLowerCase('tr-TR')
    return n ? all.filter((x) => `${x.body} ${x.context}`.toLocaleLowerCase('tr-TR').includes(n)) : all
  }, [r.data, q])

  async function add(e) {
    e.preventDefault()
    if (!body.trim()) return
    setBusy(true)
    try {
      await call(ws, 'devir_add_pearl', { p_body: body.trim(), p_context: ctx.trim() })
      setBody('')
      setCtx('')
      r.reload()
    } catch (err) {
      toast(err.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <h1 className="sr-only">Öğrenme notları</h1>
      <p className="dv-help">
        Vakalardan öğrendiklerinizi ekiple paylaşın. Bu notlar hasta kaydından bağımsızdır ve silinmez; hastayı tanıtacak bilgi yazmayın.
      </p>
      <form className="dv-card p-3 mt-3" onSubmit={add}>
        <Field label="Not" warn={privacyWarning(body)}>
          <textarea
            className="dv-input"
            rows={3}
            style={{ overflow: 'auto' }}
            placeholder="Örn. Alt duvar MI'da sağ ventrikül tutulumu için V4R'ye bak; nitrat dikkatli."
            value={body}
            maxLength={2000}
            onChange={(e) => setBody(e.target.value)}
          />
        </Field>
        <Field label="Konu (isteğe bağlı)">
          <input className="dv-input" value={ctx} maxLength={120} placeholder="Örn. Göğüs ağrısı" onChange={(e) => setCtx(e.target.value)} />
        </Field>
        <Button type="submit" variant="primary" disabled={busy || !body.trim()}>
          Notu ekle
        </Button>
      </form>
      <input className="dv-input mt-4" type="search" placeholder="Notlarda ara" value={q} onChange={(e) => setQ(e.target.value)} />
      {r.loading && !r.data && <Loading />}
      {r.error && !r.data && <ErrorBox error={r.error} onRetry={r.reload} />}
      {r.data && list.length === 0 && <Empty title={q ? 'Eşleşen not yok' : 'Henüz öğrenme notu yok'} />}
      <ul className="grid gap-2 mt-3">
        {list.map((x) => (
          <li key={x.id} className="dv-card p-3">
            {x.context && <p className="text-[13px] font-extrabold dv-muted">{x.context}</p>}
            <p className="whitespace-pre-wrap text-[16px] mt-0.5">{x.body}</p>
            <div className="flex items-center mt-1">
              <p className="text-[13px] dv-muted flex-1">
                {x.author_name}, {fmtDateTime(x.created_at)}
              </p>
              {(x.author_member_id === meId || isAdmin) && (
                <IconButton
                  label="Notu sil"
                  icon={Trash2}
                  size={17}
                  onClick={async () => {
                    if (!window.confirm('Öğrenme notu silinsin mi?')) return
                    try {
                      await call(ws, 'devir_delete_pearl', { p_pearl_id: x.id })
                      r.reload()
                    } catch (err) {
                      toast(err.message, { tone: 'error' })
                    }
                  }}
                />
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

export default function PearlsPage() {
  const ws = useWsParam()
  return (
    <WorkspaceLayout ws={ws} tab="diger" title="Öğrenme notları" back={ws ? `/devir/${ws}/ayarlar` : undefined}>
      {(snap) => <Pearls ws={ws} board={snap.data} />}
    </WorkspaceLayout>
  )
}
