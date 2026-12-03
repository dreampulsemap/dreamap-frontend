// Devir — pano: alanlar ve yataklar, tek bakışta kim nerede, ne bekliyor.
import { useMemo, useState } from 'react'
import { Plus, Search, X } from 'lucide-react'
import WorkspaceLayout, { useWsParam } from '@/components/devir/WorkspaceLayout'
import BedCard from '@/components/devir/BedCard'
import { AdmitSheet } from '@/components/devir/sheets'
import { Chip, Empty, IconButton, ZoneDot, useNow } from '@/components/devir/ui'
import { getPref, setPref } from '@/lib/devir/session'
import { itemDue } from '@/lib/devir/format'

const FILTERS = [
  ['all', 'Tümü'],
  ['mine', 'Benim'],
  ['sick', 'Kritik ve dikkat'],
  ['pending', 'Bekleyen işi olan'],
]

function norm(s) {
  return String(s || '').toLocaleLowerCase('tr-TR')
}

function Board({ ws, data }) {
  const now = useNow(30000)
  const [filter, setFilterState] = useState(() => getPref('pano-filtre', 'all'))
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [admit, setAdmit] = useState({ open: false, bedId: undefined })

  const setFilter = (f) => {
    setFilterState(f)
    setPref('pano-filtre', f)
  }

  const meId = data.me.id
  const view = useMemo(() => {
    const itemsBy = new Map()
    ;(data.items || []).forEach((i) => {
      if (!itemsBy.has(i.patient_id)) itemsBy.set(i.patient_id, [])
      itemsBy.get(i.patient_id).push(i)
    })
    const byBed = new Map()
    const unbedded = []
    ;(data.patients || []).forEach((p) => (p.bed_id ? byBed.set(p.bed_id, p) : unbedded.push(p)))
    const q = norm(query.trim())
    const match = (p) => {
      if (!p) return false
      if (q) {
        const hay = norm([p.initials, p.complaint, p.assessment, p.bed_label, (p.comorbidities || []).join(' ')].join(' '))
        if (!hay.includes(q)) return false
      }
      if (filter === 'mine') return p.responsible_member_id === meId
      if (filter === 'sick') return p.severity !== 'stable'
      if (filter === 'pending') return (itemsBy.get(p.id) || []).some((i) => i.status === 'pending')
      return true
    }
    const showEmpty = filter === 'all' && !q
    const areas = [...data.areas].sort((a, b) => a.sort_order - b.sort_order)
    const zones = areas.map((a) => {
      const beds = data.beds.filter((b) => b.area_id === a.id).sort((x, y) => x.sort_order - y.sort_order)
      const occupied = beds.filter((b) => byBed.has(b.id)).length
      const visible = beds.filter((b) => (byBed.has(b.id) ? match(byBed.get(b.id)) : showEmpty))
      return { area: a, beds, visible, occupied }
    })
    const allItems = data.items || []
    return {
      itemsBy,
      byBed,
      zones,
      unbedded: unbedded.filter(match),
      unbeddedAll: unbedded.length,
      total: data.beds.length,
      occupied: byBed.size,
      critical: (data.patients || []).filter((p) => p.severity === 'critical').length,
      consults: allItems.filter((i) => i.kind === 'consult' && i.status === 'pending').length,
      overdue: allItems.filter((i) => itemDue(i, now) === 'overdue').length,
      matched: (data.patients || []).filter(match).length,
    }
  }, [data, filter, query, meId, now])

  const openAdmit = (bed) => setAdmit({ open: true, bedId: bed ? bed.id : undefined })
  const jump = (id) => {
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const facts = [
    `${view.occupied}/${view.total} yatak dolu`,
    view.unbeddedAll ? `${view.unbeddedAll} yatak bekliyor` : null,
    view.critical ? `${view.critical} kritik` : null,
    view.consults ? `${view.consults} konsültasyon bekleniyor` : null,
  ].filter(Boolean)

  return (
    <>
      <div className="flex items-start gap-2">
        <p className="flex-1 text-[15px] font-bold" style={{ color: 'var(--dv-ink-2)' }}>
          {facts.join(', ')}
          {view.overdue > 0 && (
            <span style={{ color: 'var(--dv-critical)' }}>, {view.overdue} gecikmiş iş</span>
          )}
        </p>
        <IconButton
          label={searchOpen ? 'Aramayı kapat' : 'Hastalarda ara'}
          icon={searchOpen ? X : Search}
          onClick={() => {
            setSearchOpen((o) => !o)
            setQuery('')
          }}
        />
      </div>
      {searchOpen && (
        <input
          className="dv-input mt-1"
          autoFocus
          type="search"
          placeholder="Baş harf, şikayet, yatak, tanı…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      <div className="dv-scroll-x mt-2 pb-1" role="group" aria-label="Süzgeç">
        {FILTERS.map(([k, t]) => (
          <Chip key={k} pressed={filter === k} onClick={() => setFilter(k)}>
            {t}
          </Chip>
        ))}
      </div>
      {view.zones.length > 1 && (
        <div className="dv-scroll-x mt-2 pb-1" aria-label="Alana git">
          {view.zones.map(({ area, beds, occupied }) => (
            <button key={area.id} type="button" className="dv-chip" onClick={() => jump(`alan-${area.id}`)}>
              <ZoneDot color={area.color} />
              {area.name} {occupied}/{beds.length}
            </button>
          ))}
          {view.unbeddedAll > 0 && (
            <button type="button" className="dv-chip" onClick={() => jump('alan-yataksiz')}>
              Yatak bekleyen {view.unbeddedAll}
            </button>
          )}
        </div>
      )}

      {data.areas.length === 0 && (
        <Empty title="Henüz alan yok" action={null}>
          Yönetici, Diğer sekmesinden alan ve yatak ekleyebilir.
        </Empty>
      )}

      {filter !== 'all' && view.matched === 0 && !query && (
        <Empty title="Bu süzgece uyan hasta yok">
          {filter === 'mine' ? 'Sorumlusu siz olan hasta yok.' : 'Süzgeci “Tümü” yaparak bütün yatakları görebilirsiniz.'}
        </Empty>
      )}
      {query && view.matched === 0 && <Empty title={`“${query}” ile eşleşen hasta yok`} />}

      {view.zones.map(({ area, beds, visible, occupied }) =>
        visible.length === 0 ? null : (
          <section key={area.id} aria-labelledby={`alan-${area.id}-b`}>
            <div className="dv-zone-head" id={`alan-${area.id}`}>
              <span className="dv-zone-swatch" style={{ background: `var(--dv-zone-${area.color})` }} />
              <h2 id={`alan-${area.id}-b`} className="dv-h2 flex-1">
                {area.name}
              </h2>
              <span className="font-bold dv-muted text-[15px]">
                {occupied}/{beds.length} dolu
              </span>
            </div>
            <div className="dv-grid">
              {visible.map((b) => (
                <BedCard
                  key={b.id}
                  ws={ws}
                  bed={b}
                  patient={view.byBed.get(b.id)}
                  items={view.itemsBy.get(view.byBed.get(b.id)?.id)}
                  members={data.members}
                  meId={meId}
                  color={area.color}
                  now={now}
                  onAdmit={openAdmit}
                />
              ))}
            </div>
          </section>
        )
      )}

      {view.unbedded.length > 0 && (
        <section aria-labelledby="alan-yataksiz-b">
          <div className="dv-zone-head" id="alan-yataksiz">
            <span className="dv-zone-swatch" style={{ background: 'var(--dv-line-strong)' }} />
            <h2 id="alan-yataksiz-b" className="dv-h2 flex-1">
              Yatak bekleyenler
            </h2>
            <span className="font-bold dv-muted text-[15px]">{view.unbedded.length}</span>
          </div>
          <div className="dv-grid">
            {view.unbedded.map((p) => (
              <BedCard
                key={p.id}
                ws={ws}
                bed={null}
                patient={p}
                items={view.itemsBy.get(p.id)}
                members={data.members}
                meId={meId}
                color="gray"
                now={now}
                onAdmit={openAdmit}
              />
            ))}
          </div>
        </section>
      )}

      <div aria-hidden="true" style={{ height: 64 }} />
      <button type="button" className="dv-fab" onClick={() => openAdmit(null)}>
        <Plus size={22} aria-hidden="true" />
        Hasta ekle
      </button>

      <AdmitSheet
        open={admit.open}
        onClose={() => setAdmit({ open: false, bedId: undefined })}
        ws={ws}
        data={data}
        bedId={admit.bedId}
      />
    </>
  )
}

export default function BoardPage() {
  const ws = useWsParam()
  return (
    <WorkspaceLayout ws={ws} tab="pano">
      {(snap) => <Board ws={ws} data={snap.data} />}
    </WorkspaceLayout>
  )
}
