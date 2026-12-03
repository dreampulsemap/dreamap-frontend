// Devir — küçük arayüz parçaları.
import { cloneElement, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { SEVERITY, nameInitials } from '@/lib/devir/format'

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

export function Button({ variant, size, block, icon: Icon, children, className = '', ...props }) {
  const cls = [
    'dv-btn',
    variant ? `dv-btn-${variant}` : '',
    size === 'sm' ? 'dv-btn-sm' : '',
    block ? 'dv-btn-block' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <button type="button" className={cls} {...props}>
      {Icon && <Icon size={size === 'sm' ? 16 : 18} aria-hidden="true" />}
      {children}
    </button>
  )
}

export function IconButton({ label, icon: Icon, size = 22, className = '', ...props }) {
  return (
    <button type="button" className={`dv-icon-btn ${className}`} aria-label={label} title={label} {...props}>
      <Icon size={size} aria-hidden="true" />
    </button>
  )
}

export function Chip({ pressed, children, ...props }) {
  return (
    <button type="button" className="dv-chip" aria-pressed={pressed ? 'true' : 'false'} {...props}>
      {children}
    </button>
  )
}

export function Seg({ options, value, onChange, label, className = '' }) {
  return (
    <div className={`dv-seg ${className}`} role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button
          key={String(v)}
          type="button"
          data-v={v}
          aria-pressed={value === v ? 'true' : 'false'}
          onClick={() => onChange(v)}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

// Tek bir input/select/textarea sarıyorsa etiketi ona bağlar (ekran okuyucu).
export function Field({ label, help, warn, children, className = '' }) {
  const id = useId()
  const single = isValidElement(children) && ['input', 'select', 'textarea'].includes(children.type)
  const control = single && !children.props.id ? cloneElement(children, { id }) : children
  return (
    <div className={`mb-3 ${className}`}>
      {label &&
        (single ? (
          <label className="dv-label" htmlFor={children.props.id || id}>
            {label}
          </label>
        ) : (
          <span className="dv-label">{label}</span>
        ))}
      {control}
      {warn ? <div className="dv-warn">{warn}</div> : help ? <div className="dv-help">{help}</div> : null}
    </div>
  )
}

// Yazdıkça uzayan metin kutusu.
export function AutoTextarea({ value, minRows = 2, className = '', ...props }) {
  const ref = useRef(null)
  useIsoLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value])
  return <textarea ref={ref} rows={minRows} value={value} className={`dv-input ${className}`} {...props} />
}

export function Sheet({ open, onClose, title, children, footer }) {
  const titleId = useId()
  useEffect(() => {
    if (!open) return undefined
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div
      className="dv-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="dv-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="dv-sheet-head">
          <h2 id={titleId} className="dv-h2 flex-1">
            {title}
          </h2>
          <IconButton label="Kapat" icon={X} onClick={onClose} />
        </div>
        <div className="dv-sheet-body">{children}</div>
        {footer && <div className="dv-sheet-foot">{footer}</div>}
      </div>
    </div>
  )
}

export function Spinner({ label = 'Yükleniyor' }) {
  return <div className="dv-spin" role="progressbar" aria-label={label} />
}

export function Loading({ text = 'Yükleniyor…' }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 dv-muted">
      <Spinner />
      <span>{text}</span>
    </div>
  )
}

export function ErrorBox({ error, onRetry }) {
  if (!error) return null
  return (
    <div className="dv-card p-4 my-3" role="alert">
      <p className="font-bold">{error.message || 'Bir sorun oluştu.'}</p>
      {onRetry && (
        <Button size="sm" className="mt-3" onClick={onRetry}>
          Tekrar dene
        </Button>
      )}
    </div>
  )
}

export function Empty({ title, children, action }) {
  return (
    <div className="text-center py-10 px-4">
      <p className="font-extrabold text-lg">{title}</p>
      {children && <p className="dv-muted mt-1 max-w-md mx-auto">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Avatar({ name, me, title }) {
  return (
    <span className={`dv-av ${me ? 'dv-av-me' : ''}`} title={title || name} aria-label={title || name}>
      {me ? 'Ben' : nameInitials(name)}
    </span>
  )
}

export function SevBadge({ severity }) {
  if (!severity || severity === 'stable') return null
  return (
    <span className="dv-sev" data-sev={severity}>
      {SEVERITY[severity]}
    </span>
  )
}

export function ZoneSwatch({ color, className = '' }) {
  return <span className={`dv-zone-swatch ${className}`} style={{ background: `var(--dv-zone-${color || 'gray'})` }} />
}

export function ZoneDot({ color }) {
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'inline-block',
        width: 10,
        height: 10,
        borderRadius: 3,
        background: `var(--dv-zone-${color || 'gray'})`,
        flexShrink: 0,
      }}
    />
  )
}

// Ekran okuyucu için gizli metin.
export function Sr({ children }) {
  return <span className="sr-only">{children}</span>
}

// Dakikada bir yenilenen "şimdi" (acilde kalış süreleri için).
export function useNow(every = 30000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every)
    return () => clearInterval(t)
  }, [every])
  return now
}
