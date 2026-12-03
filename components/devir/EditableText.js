// Devir — otomatik kaydeden metin alanı.
// Yazmayı bırakınca (1,2 sn) ve alandan çıkınca kaydeder. Düzenlemeye
// başladığınız andaki değeri "taban" olarak gönderir; bu arada başka biri
// aynı alanı değiştirdiyse üzerine yazmaz, iki sürümü gösterip seçtirir.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from './ui'
import { mutate } from '@/lib/devir/store'
import { privacyWarning } from '@/lib/devir/format'

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

const STATUS_TEXT = {
  dirty: 'Kaydedilmedi',
  saving: 'Kaydediliyor…',
  saved: 'Kaydedildi',
}

export default function EditableText({
  ws,
  patient,
  field,
  label,
  placeholder,
  multiline = true,
  minRows = 2,
  maxLength = 8000,
  tools,
  onPatient,
}) {
  const server = patient?.[field] ?? ''
  const [draft, setDraft] = useState(server)
  const [state, setState] = useState('idle')
  const [error, setError] = useState(null)
  const [conflict, setConflict] = useState(null)
  const base = useRef(server)
  const draftRef = useRef(server)
  const timer = useRef(null)
  const savedTimer = useRef(null)
  const inputRef = useRef(null)
  const saving = useRef(false)

  // Uzaktan gelen değişiklik: yerelde kaydedilmemiş bir şey yoksa al.
  useEffect(() => {
    if (draftRef.current === base.current && !saving.current) {
      base.current = server
      draftRef.current = server
      setDraft(server)
    }
  }, [server])

  useIsoLayoutEffect(() => {
    const el = inputRef.current
    if (!el || !multiline) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [draft, multiline])

  useEffect(
    () => () => {
      clearTimeout(timer.current)
      clearTimeout(savedTimer.current)
    },
    []
  )

  async function save({ force = false } = {}) {
    clearTimeout(timer.current)
    const value = draftRef.current
    if (value === base.current && !force) {
      if (state === 'dirty') setState('idle')
      return
    }
    if (saving.current) {
      timer.current = setTimeout(() => save({ force }), 600)
      return
    }
    saving.current = true
    setState('saving')
    setError(null)
    try {
      const res = await mutate(
        ws,
        'devir_update_patient',
        {
          p_patient_id: patient.id,
          p_patch: { [field]: value },
          p_base: force ? null : { [field]: base.current },
        },
        { patientId: patient.id, refreshBoard: 'lazy', quiet: true }
      )
      if (res && res.ok === false) {
        const c = (res.conflicts || []).find((x) => x.field === field)
        setConflict({ current: c?.current ?? '', by: res.patient?.updated_by_name || 'başka biri' })
        setState('conflict')
        return
      }
      base.current = value
      setConflict(null)
      if (onPatient && res?.patient) onPatient(res.patient)
      if (draftRef.current === value) {
        setState('saved')
        clearTimeout(savedTimer.current)
        savedTimer.current = setTimeout(() => setState((s) => (s === 'saved' ? 'idle' : s)), 2000)
      } else {
        setState('dirty')
        timer.current = setTimeout(() => save(), 1200)
      }
    } catch (e) {
      setError(e.message)
      setState('error')
    } finally {
      saving.current = false
    }
  }

  function change(v) {
    draftRef.current = v
    setDraft(v)
    if (state !== 'conflict') {
      setState('dirty')
      clearTimeout(timer.current)
      timer.current = setTimeout(() => save(), 1200)
    }
  }

  const api = {
    value: draft,
    insert(text) {
      const el = inputRef.current
      const cur = draftRef.current
      let next
      if (el && typeof el.selectionStart === 'number' && document.activeElement === el) {
        const s = el.selectionStart
        const e = el.selectionEnd
        next = cur.slice(0, s) + text + cur.slice(e)
        requestAnimationFrame(() => {
          el.focus()
          el.selectionStart = el.selectionEnd = s + text.length
        })
      } else {
        next = cur ? `${cur}${cur.endsWith('\n') ? '' : '\n'}${text}` : text
        requestAnimationFrame(() => el && el.focus())
      }
      change(next.slice(0, maxLength))
    },
    set(text) {
      change(String(text).slice(0, maxLength))
    },
  }

  const warn = privacyWarning(draft)
  const Tag = multiline ? 'textarea' : 'input'

  return (
    <div className="mb-4">
      <div className="flex items-end gap-2 mb-1">
        <label className="dv-label mb-0 flex-1" htmlFor={`f-${field}`}>
          {label}
        </label>
        {STATUS_TEXT[state] && (
          <span
            className="text-[12px] font-bold"
            style={{ color: state === 'dirty' ? 'var(--dv-watch)' : 'var(--dv-muted)' }}
            aria-live="polite"
          >
            {STATUS_TEXT[state]}
          </span>
        )}
      </div>
      <Tag
        id={`f-${field}`}
        ref={inputRef}
        className="dv-input"
        rows={multiline ? minRows : undefined}
        value={draft}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(e) => change(e.target.value)}
        onBlur={() => {
          // Çakışma çözülürken (düğmeye dokununca alan odağı kaybeder) yeniden
          // kaydetmeye çalışma; seçim düğmeleri kaydı kendisi yapar.
          if (state !== 'conflict') save()
        }}
      />
      {tools && (
        <div className="dv-chips mt-1.5">
          {tools.map((t) => (
            <button key={t.label} type="button" className="dv-chip" onClick={() => t.run(api)}>
              {t.label}
            </button>
          ))}
        </div>
      )}
      {warn && <div className="dv-warn">{warn}</div>}
      {state === 'error' && (
        <div className="dv-warn flex items-center gap-2 flex-wrap" role="alert">
          {error}
          <Button size="sm" onClick={() => save()}>
            Tekrar dene
          </Button>
        </div>
      )}
      {state === 'conflict' && conflict && (
        <div className="dv-card p-3 mt-2" role="alert" style={{ borderColor: 'var(--dv-watch)' }}>
          <p className="font-bold">Siz yazarken {conflict.by} bu alanı değiştirdi. Hangisi kalsın?</p>
          <p className="dv-label mt-2">Onların sürümü</p>
          <p className="whitespace-pre-wrap text-[15px]">{String(conflict.current || '(boş)')}</p>
          <div className="flex flex-wrap gap-2 mt-3">
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setConflict(null)
                save({ force: true })
              }}
            >
              Benimkini kaydet
            </Button>
            <Button
              size="sm"
              onClick={() => {
                const cur = String(conflict.current || '')
                base.current = cur
                draftRef.current = cur
                setDraft(cur)
                setConflict(null)
                setState('idle')
              }}
            >
              Onlarınkini al
            </Button>
            <Button
              size="sm"
              onClick={() => {
                const cur = String(conflict.current || '')
                const merged = (cur ? `${cur}\n${draftRef.current}` : draftRef.current).slice(0, maxLength)
                base.current = cur
                draftRef.current = merged
                setDraft(merged)
                setConflict(null)
                setState('dirty')
                clearTimeout(timer.current)
                timer.current = setTimeout(() => save(), 300)
              }}
            >
              İkisini birleştir
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
