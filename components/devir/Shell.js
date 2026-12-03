// Devir — sayfa kabuğu: tema değişkenleri, yazı tipi, bildirimler (toast).
// Lunosfer'in global stillerinden bağımsız görünsün diye her şey .dv-root
// altında; yazı tipi siteden sunuluyor (Google'a istek gitmez).
import Head from 'next/head'
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { getThemePref } from '@/lib/devir/session'

const ToastContext = createContext(() => {})
export const useToast = () => useContext(ToastContext)

export function applyTheme(pref) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (pref === 'light' || pref === 'dark') root.setAttribute('data-dv-theme', pref)
  else root.removeAttribute('data-dv-theme')
  const dark =
    pref === 'dark' ||
    (pref !== 'light' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', dark ? '#0F141A' : '#EDF0F3')
}

export default function Shell({ title = 'Devir', children }) {
  const [toasts, setToasts] = useState([])

  const toast = useCallback((message, opts = {}) => {
    const id = Math.random().toString(36).slice(2)
    setToasts((list) => [...list.slice(-2), { id, message, tone: opts.tone || 'info' }])
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), opts.duration || 3200)
  }, [])

  useEffect(() => {
    applyTheme(getThemePref())
    document.body.classList.add('dv-body')
    return () => {
      document.body.classList.remove('dv-body')
      document.documentElement.removeAttribute('data-dv-theme')
    }
  }, [])

  return (
    <ToastContext.Provider value={toast}>
      <Head>
        <title>{title === 'Devir' ? 'Devir — hasta devir-teslim panosu' : `${title} · Devir`}</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
        <meta name="description" content="Acil ve servis ekipleri için kodla girilen hasta devir-teslim panosu." />
        <meta name="apple-mobile-web-app-title" content="Devir" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
      </Head>
      <div className="dv-root">{children}</div>
      <div className="dv-toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`dv-toast dv-toast-${t.tone}`}>
            {t.message}
          </div>
        ))}
      </div>
      <style jsx global>{`
        @font-face {
          font-family: 'Atkinson Next';
          src: url('/devir/fonts/atkinson-hyperlegible-next-latin-ext-wght-normal.woff2') format('woff2-variations'),
            url('/devir/fonts/atkinson-hyperlegible-next-latin-ext-wght-normal.woff2') format('woff2');
          font-weight: 200 800;
          font-style: normal;
          font-display: swap;
          unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329,
            U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
        }
        @font-face {
          font-family: 'Atkinson Next';
          src: url('/devir/fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2') format('woff2-variations'),
            url('/devir/fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2') format('woff2');
          font-weight: 200 800;
          font-style: normal;
          font-display: swap;
          unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308,
            U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
        }

        :root {
          --dv-bg: #edf0f3;
          --dv-surface: #ffffff;
          --dv-surface-2: #f5f7f9;
          --dv-line: #d6dce3;
          --dv-line-strong: #aab4c1;
          --dv-ink: #111827;
          --dv-ink-2: #2f3a4a;
          --dv-muted: #5a6677;
          --dv-invert: #ffffff;
          --dv-focus: #1d5fd8;
          --dv-critical: #c0182d;
          --dv-critical-bg: #fdecee;
          --dv-watch: #9a5800;
          --dv-watch-bg: #fff3dc;
          --dv-ok: #11764a;
          --dv-ok-bg: #e4f5ec;
          --dv-zone-yellow: #e0aa00;
          --dv-zone-red: #d42638;
          --dv-zone-green: #1c9a55;
          --dv-zone-blue: #2262e6;
          --dv-zone-purple: #7a3fe0;
          --dv-zone-orange: #e2670b;
          --dv-zone-pink: #cf2a77;
          --dv-zone-gray: #6b7686;
          --dv-monitor-bg: #ffffff;
          --dv-v-hr: #08844a;
          --dv-v-spo2: #0778a0;
          --dv-v-bp: #b3203d;
          --dv-v-rr: #866600;
          --dv-v-temp: #b25500;
          --dv-v-glu: #5a3cb5;
          --dv-shadow: 0 12px 32px rgba(17, 24, 39, 0.2);
          --dv-backdrop: rgba(17, 24, 39, 0.45);
        }
        :root[data-dv-theme='dark'] {
          --dv-bg: #0f141a;
          --dv-surface: #171e26;
          --dv-surface-2: #1d2530;
          --dv-line: #2b3542;
          --dv-line-strong: #485569;
          --dv-ink: #e9eef4;
          --dv-ink-2: #c5cfdb;
          --dv-muted: #95a3b4;
          --dv-invert: #0f141a;
          --dv-focus: #6ea8ff;
          --dv-critical: #ff5468;
          --dv-critical-bg: #3a1218;
          --dv-watch: #ffb224;
          --dv-watch-bg: #382709;
          --dv-ok: #3dd68c;
          --dv-ok-bg: #0f2e21;
          --dv-zone-yellow: #f5c518;
          --dv-zone-red: #ff4f61;
          --dv-zone-green: #34d17e;
          --dv-zone-blue: #5b9bff;
          --dv-zone-purple: #a98bff;
          --dv-zone-orange: #ff9040;
          --dv-zone-pink: #ff6fb0;
          --dv-zone-gray: #8e9aab;
          --dv-monitor-bg: #070a0e;
          --dv-v-hr: #3deb8f;
          --dv-v-spo2: #39d7f6;
          --dv-v-bp: #ff6f86;
          --dv-v-rr: #ffdd4a;
          --dv-v-temp: #ffa046;
          --dv-v-glu: #b9a3ff;
          --dv-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
          --dv-backdrop: rgba(0, 0, 0, 0.6);
        }
        @media (prefers-color-scheme: dark) {
          :root:not([data-dv-theme='light']) {
            --dv-bg: #0f141a;
            --dv-surface: #171e26;
            --dv-surface-2: #1d2530;
            --dv-line: #2b3542;
            --dv-line-strong: #485569;
            --dv-ink: #e9eef4;
            --dv-ink-2: #c5cfdb;
            --dv-muted: #95a3b4;
            --dv-invert: #0f141a;
            --dv-focus: #6ea8ff;
            --dv-critical: #ff5468;
            --dv-critical-bg: #3a1218;
            --dv-watch: #ffb224;
            --dv-watch-bg: #382709;
            --dv-ok: #3dd68c;
            --dv-ok-bg: #0f2e21;
            --dv-zone-yellow: #f5c518;
            --dv-zone-red: #ff4f61;
            --dv-zone-green: #34d17e;
            --dv-zone-blue: #5b9bff;
            --dv-zone-purple: #a98bff;
            --dv-zone-orange: #ff9040;
            --dv-zone-pink: #ff6fb0;
            --dv-zone-gray: #8e9aab;
            --dv-monitor-bg: #070a0e;
            --dv-v-hr: #3deb8f;
            --dv-v-spo2: #39d7f6;
            --dv-v-bp: #ff6f86;
            --dv-v-rr: #ffdd4a;
            --dv-v-temp: #ffa046;
            --dv-v-glu: #b9a3ff;
            --dv-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
            --dv-backdrop: rgba(0, 0, 0, 0.6);
          }
        }

        body.dv-body {
          background: var(--dv-bg);
          color: var(--dv-ink);
        }
        .dv-root {
          min-height: 100vh;
          min-height: 100dvh;
          background: var(--dv-bg);
          color: var(--dv-ink);
          font-family: 'Atkinson Next', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
          font-size: 16px;
          line-height: 1.42;
          font-variant-numeric: tabular-nums;
          -webkit-font-smoothing: antialiased;
          -webkit-tap-highlight-color: transparent;
        }
        .dv-root h1,
        .dv-root h2,
        .dv-root h3,
        .dv-root h4 {
          font-family: inherit;
          margin: 0;
          letter-spacing: -0.01em;
        }
        .dv-root button,
        .dv-root input,
        .dv-root select,
        .dv-root textarea {
          font-family: inherit;
        }
        .dv-root a {
          color: inherit;
        }
        .dv-root :focus-visible {
          outline: 2px solid var(--dv-focus);
          outline-offset: 2px;
        }
        .dv-muted {
          color: var(--dv-muted);
        }

        /* --- düğmeler ve girişler --- */
        .dv-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.45rem;
          min-height: 44px;
          padding: 0 1rem;
          border-radius: 10px;
          border: 1px solid var(--dv-line-strong);
          background: var(--dv-surface);
          color: var(--dv-ink);
          font-size: 15px;
          font-weight: 700;
          cursor: pointer;
          text-decoration: none;
          white-space: nowrap;
          transition: background-color 0.12s, transform 0.06s;
        }
        .dv-btn:active {
          transform: scale(0.98);
        }
        .dv-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .dv-btn-primary {
          background: var(--dv-ink);
          border-color: var(--dv-ink);
          color: var(--dv-invert);
        }
        .dv-btn-danger {
          background: transparent;
          border-color: var(--dv-critical);
          color: var(--dv-critical);
        }
        .dv-btn-ghost {
          background: transparent;
          border-color: transparent;
        }
        .dv-btn-sm {
          min-height: 36px;
          padding: 0 0.7rem;
          font-size: 14px;
          border-radius: 8px;
        }
        .dv-btn-block {
          width: 100%;
        }
        .dv-icon-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 44px;
          height: 44px;
          border-radius: 10px;
          border: 0;
          background: transparent;
          color: var(--dv-ink);
          cursor: pointer;
        }
        .dv-icon-btn:hover {
          background: var(--dv-surface-2);
        }
        .dv-input {
          width: 100%;
          min-height: 44px;
          padding: 0.6rem 0.75rem;
          border: 1px solid var(--dv-line-strong);
          border-radius: 8px;
          background: var(--dv-surface);
          color: var(--dv-ink);
          font-size: 16px;
          line-height: 1.45;
        }
        .dv-input::placeholder {
          color: var(--dv-muted);
          opacity: 0.8;
        }
        .dv-input:focus {
          outline: 2px solid var(--dv-focus);
          outline-offset: 0;
          border-color: transparent;
        }
        textarea.dv-input {
          resize: none;
          overflow: hidden;
        }
        select.dv-input {
          appearance: auto;
        }
        .dv-code-input {
          font-size: 24px;
          font-weight: 800;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          text-align: center;
        }
        .dv-label {
          display: block;
          font-size: 13px;
          font-weight: 700;
          color: var(--dv-muted);
          margin-bottom: 4px;
        }
        .dv-help {
          font-size: 13px;
          color: var(--dv-muted);
          margin-top: 4px;
        }
        .dv-warn {
          font-size: 13px;
          color: var(--dv-critical);
          font-weight: 700;
          margin-top: 4px;
        }

        /* --- çipler ve segment --- */
        .dv-chip {
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          min-height: 36px;
          padding: 0 0.8rem;
          border-radius: 999px;
          border: 1px solid var(--dv-line-strong);
          background: var(--dv-surface);
          color: var(--dv-ink-2);
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }
        .dv-chip[aria-pressed='true'] {
          background: var(--dv-ink);
          border-color: var(--dv-ink);
          color: var(--dv-invert);
        }
        .dv-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .dv-scroll-x {
          display: flex;
          gap: 6px;
          overflow-x: auto;
          scrollbar-width: none;
          -webkit-overflow-scrolling: touch;
        }
        .dv-scroll-x::-webkit-scrollbar {
          display: none;
        }
        .dv-seg {
          display: inline-flex;
          border: 1px solid var(--dv-line-strong);
          border-radius: 10px;
          overflow: hidden;
          background: var(--dv-surface);
        }
        .dv-seg button {
          min-height: 40px;
          padding: 0 0.85rem;
          border: 0;
          border-left: 1px solid var(--dv-line);
          background: transparent;
          color: var(--dv-ink-2);
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
        }
        .dv-seg button:first-child {
          border-left: 0;
        }
        .dv-seg button[aria-pressed='true'] {
          background: var(--dv-ink);
          color: var(--dv-invert);
        }
        .dv-seg-sev button[aria-pressed='true'][data-v='watch'] {
          background: var(--dv-watch);
          color: #fff;
        }
        .dv-seg-sev button[aria-pressed='true'][data-v='critical'] {
          background: var(--dv-critical);
          color: #fff;
        }

        /* --- kart ve bölüm --- */
        .dv-card {
          background: var(--dv-surface);
          border: 1px solid var(--dv-line);
          border-radius: 12px;
        }
        .dv-section {
          margin-top: 22px;
          scroll-margin-top: 112px;
        }
        .dv-h2 {
          font-size: 19px;
          font-weight: 800;
        }
        .dv-h3 {
          font-size: 15px;
          font-weight: 800;
          color: var(--dv-ink-2);
        }

        /* --- üst çubuk ve alt menü --- */
        .dv-top {
          position: sticky;
          top: 0;
          z-index: 30;
          background: var(--dv-bg);
          border-bottom: 1px solid var(--dv-line);
          padding-top: env(safe-area-inset-top, 0px);
        }
        .dv-top-row {
          display: flex;
          align-items: center;
          gap: 6px;
          min-height: 56px;
          padding: 0 8px 0 12px;
          max-width: 1280px;
          margin: 0 auto;
        }
        .dv-main {
          max-width: 1280px;
          margin: 0 auto;
          padding: 12px 12px calc(96px + env(safe-area-inset-bottom, 0px));
        }
        .dv-nav {
          position: fixed;
          left: 0;
          right: 0;
          bottom: 0;
          z-index: 30;
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          background: var(--dv-surface);
          border-top: 1px solid var(--dv-line);
          padding-bottom: env(safe-area-inset-bottom, 0px);
        }
        .dv-nav a {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 2px;
          min-height: 58px;
          color: var(--dv-muted);
          font-size: 12px;
          font-weight: 700;
          text-decoration: none;
        }
        .dv-nav a[aria-current='page'] {
          color: var(--dv-ink);
        }
        .dv-nav a[aria-current='page']::before {
          content: '';
          position: absolute;
          top: 0;
          left: 28%;
          right: 28%;
          height: 3px;
          border-radius: 0 0 3px 3px;
          background: var(--dv-ink);
        }
        .dv-badge {
          position: absolute;
          top: 6px;
          left: calc(50% + 6px);
          min-width: 18px;
          height: 18px;
          padding: 0 5px;
          border-radius: 9px;
          background: var(--dv-critical);
          color: #fff;
          font-size: 11px;
          font-weight: 800;
          line-height: 18px;
          text-align: center;
        }
        .dv-fab {
          position: fixed;
          right: 16px;
          bottom: calc(74px + env(safe-area-inset-bottom, 0px));
          z-index: 25;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          height: 52px;
          padding: 0 18px 0 14px;
          border-radius: 26px;
          border: 0;
          background: var(--dv-ink);
          color: var(--dv-invert);
          font-size: 16px;
          font-weight: 800;
          box-shadow: var(--dv-shadow);
          cursor: pointer;
        }

        /* --- canlı durum ve kişiler --- */
        .dv-live {
          display: inline-block;
          width: 9px;
          height: 9px;
          border-radius: 50%;
          background: var(--dv-muted);
          flex-shrink: 0;
        }
        .dv-live[data-s='live'] {
          background: var(--dv-ok);
        }
        .dv-live[data-s='polling'] {
          background: var(--dv-watch);
        }
        .dv-live[data-s='offline'] {
          background: var(--dv-critical);
        }
        .dv-av {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 28px;
          height: 28px;
          border-radius: 50%;
          background: var(--dv-surface-2);
          border: 1px solid var(--dv-line-strong);
          color: var(--dv-ink-2);
          font-size: 11px;
          font-weight: 800;
          flex-shrink: 0;
        }
        .dv-av-me {
          background: var(--dv-ink);
          border-color: var(--dv-ink);
          color: var(--dv-invert);
        }
        .dv-avs {
          display: flex;
        }
        .dv-avs .dv-av {
          margin-left: -6px;
          box-shadow: 0 0 0 2px var(--dv-bg);
        }

        /* --- pano --- */
        .dv-zone-head {
          display: flex;
          align-items: center;
          gap: 10px;
          margin: 22px 0 10px;
          scroll-margin-top: 112px;
        }
        .dv-zone-swatch {
          width: 6px;
          align-self: stretch;
          min-height: 26px;
          border-radius: 3px;
        }
        .dv-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
        }
        @media (min-width: 640px) {
          .dv-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }
        @media (min-width: 900px) {
          .dv-grid {
            grid-template-columns: repeat(4, minmax(0, 1fr));
          }
        }
        @media (min-width: 1200px) {
          .dv-grid {
            grid-template-columns: repeat(6, minmax(0, 1fr));
          }
        }
        .dv-bed {
          position: relative;
          display: flex;
          flex-direction: column;
          gap: 3px;
          min-height: 128px;
          padding: 9px 10px 9px 15px;
          border-radius: 12px;
          border: 1px solid var(--dv-line);
          background: var(--dv-surface);
          color: var(--dv-ink);
          text-align: left;
          text-decoration: none;
          overflow: hidden;
          cursor: pointer;
        }
        .dv-bed::before {
          content: '';
          position: absolute;
          left: 0;
          top: 0;
          bottom: 0;
          width: 6px;
          background: var(--zone);
        }
        .dv-bed[data-sev='critical'] {
          border-color: var(--dv-critical);
          box-shadow: inset 0 0 0 1px var(--dv-critical);
        }
        .dv-bed[data-sev='watch'] {
          border-color: var(--dv-watch);
          box-shadow: inset 0 0 0 1px var(--dv-watch);
        }
        .dv-bed-empty {
          background: transparent;
          border: 1.5px dashed var(--dv-line-strong);
          min-height: 72px;
          justify-content: space-between;
        }
        .dv-bed-empty::before {
          opacity: 0.35;
        }
        .dv-bed-label {
          font-size: 22px;
          font-weight: 800;
          line-height: 1.05;
          letter-spacing: -0.01em;
        }
        .dv-sev {
          display: inline-flex;
          align-items: center;
          height: 20px;
          padding: 0 7px;
          border-radius: 5px;
          font-size: 12px;
          font-weight: 800;
        }
        .dv-sev[data-sev='critical'] {
          background: var(--dv-critical);
          color: #fff;
        }
        .dv-sev[data-sev='watch'] {
          background: var(--dv-watch-bg);
          color: var(--dv-watch);
          box-shadow: inset 0 0 0 1px var(--dv-watch);
        }
        .dv-count {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          font-size: 13px;
          font-weight: 800;
          color: var(--dv-ink-2);
        }
        .dv-count[data-due='overdue'] {
          color: var(--dv-critical);
        }
        .dv-count[data-due='soon'] {
          color: var(--dv-watch);
        }
        .dv-los[data-l='watch'] {
          color: var(--dv-watch);
          font-weight: 800;
        }
        .dv-los[data-l='critical'] {
          color: var(--dv-critical);
          font-weight: 800;
        }
        .dv-tag {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          height: 22px;
          padding: 0 7px;
          border-radius: 6px;
          background: var(--dv-surface-2);
          border: 1px solid var(--dv-line);
          font-size: 12px;
          font-weight: 700;
          color: var(--dv-ink-2);
          white-space: nowrap;
        }
        .dv-tag-alert {
          background: var(--dv-critical-bg);
          border-color: var(--dv-critical);
          color: var(--dv-critical);
        }

        /* --- vital monitörü --- */
        .dv-monitor {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 1px;
          background: var(--dv-line);
          border: 1px solid var(--dv-line);
          border-radius: 12px;
          overflow: hidden;
        }
        @media (min-width: 640px) {
          .dv-monitor {
            grid-template-columns: repeat(6, minmax(0, 1fr));
          }
        }
        .dv-vital {
          background: var(--dv-monitor-bg);
          padding: 8px 10px;
          min-height: 66px;
        }
        .dv-vital-k {
          font-size: 12px;
          font-weight: 800;
          color: var(--dv-muted);
        }
        .dv-vital-v {
          font-size: 26px;
          font-weight: 800;
          line-height: 1.1;
          color: var(--c, var(--dv-ink));
        }
        .dv-vital-v small {
          font-size: 13px;
          font-weight: 700;
          margin-left: 2px;
        }

        /* --- sayfa altı (sheet) --- */
        .dv-backdrop {
          position: fixed;
          inset: 0;
          z-index: 60;
          background: var(--dv-backdrop);
          display: flex;
          align-items: flex-end;
          justify-content: center;
          animation: dv-fade 0.14s ease-out;
        }
        .dv-sheet {
          width: 100%;
          max-height: 92dvh;
          display: flex;
          flex-direction: column;
          background: var(--dv-surface);
          color: var(--dv-ink);
          border-radius: 16px 16px 0 0;
          box-shadow: var(--dv-shadow);
          animation: dv-up 0.18s ease-out;
        }
        @media (min-width: 640px) {
          .dv-backdrop {
            align-items: center;
            padding: 24px;
          }
          .dv-sheet {
            max-width: 560px;
            border-radius: 16px;
            max-height: 86dvh;
          }
        }
        .dv-sheet-head {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px 8px 6px 16px;
          border-bottom: 1px solid var(--dv-line);
        }
        .dv-sheet-body {
          padding: 14px 16px;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
        }
        .dv-sheet-foot {
          display: flex;
          gap: 8px;
          padding: 10px 16px calc(12px + env(safe-area-inset-bottom, 0px));
          border-top: 1px solid var(--dv-line);
        }
        @keyframes dv-up {
          from {
            transform: translateY(24px);
            opacity: 0.6;
          }
          to {
            transform: none;
            opacity: 1;
          }
        }
        @keyframes dv-fade {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }

        /* --- bildirim --- */
        .dv-toasts {
          position: fixed;
          left: 0;
          right: 0;
          bottom: calc(84px + env(safe-area-inset-bottom, 0px));
          z-index: 80;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
          pointer-events: none;
          padding: 0 16px;
        }
        .dv-toast {
          max-width: 460px;
          padding: 10px 14px;
          border-radius: 10px;
          background: var(--dv-ink);
          color: var(--dv-invert);
          font-size: 15px;
          font-weight: 700;
          box-shadow: var(--dv-shadow);
          font-family: 'Atkinson Next', system-ui, sans-serif;
        }
        .dv-toast-error {
          background: var(--dv-critical);
          color: #fff;
        }

        .dv-spin {
          width: 22px;
          height: 22px;
          border-radius: 50%;
          border: 3px solid var(--dv-line);
          border-top-color: var(--dv-ink);
          animation: dv-rot 0.8s linear infinite;
        }
        @keyframes dv-rot {
          to {
            transform: rotate(360deg);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .dv-root *,
          .dv-backdrop,
          .dv-sheet {
            animation: none !important;
            transition: none !important;
          }
          .dv-spin {
            animation: dv-rot 2.4s linear infinite !important;
          }
        }

        @media print {
          .dv-top,
          .dv-nav,
          .dv-fab,
          .dv-noprint,
          .dv-toasts {
            display: none !important;
          }
          body.dv-body,
          .dv-root {
            background: #fff !important;
            color: #000 !important;
          }
          .dv-main {
            padding: 0 !important;
            max-width: none !important;
          }
          .dv-card,
          .dv-print-block {
            break-inside: avoid;
            border-color: #999 !important;
          }
        }
      `}</style>
    </ToastContext.Provider>
  )
}
