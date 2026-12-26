import { Fragment, useEffect, type ReactNode } from 'react'
import { DialogShell } from './DialogShell'
import { Button } from '../ui/Button'
import {
  RELEASES_PAGE,
  closeUpdateDialog,
  dismissUpdateNotice,
  openPatternSoftUrl,
  openUpdateDialog,
  shouldAnnounce,
  skipUpdateVersion,
  useUpdateState,
  type UpdateInfo,
} from '../services/updates'
import {
  defaultSelfUpdateTransport,
  installUpdate,
  loadSelfUpdateSupport,
  useSelfUpdateState,
  type SelfUpdateState,
  type SelfUpdateTransport,
} from '../services/selfUpdate'
import { t } from '../i18n'

function open(url: string) {
  void openPatternSoftUrl(url)
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
}

function formatSize(bytes: number): string {
  if (!bytes) return ''
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(0)} MB` : `${Math.max(1, Math.round(bytes / 1024))} kB`
}

// ─── Release notes: a small, safe markdown subset (no raw HTML) ────────────

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /(\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\))/g
  let last = 0
  let m: RegExpExecArray | null
  let i = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const key = `${keyBase}-${i++}`
    if (m[2] !== undefined) out.push(<strong key={key}>{m[2]}</strong>)
    else if (m[3] !== undefined) out.push(<code key={key} className="text-xs" style={{ background: 'var(--color-app-bg)', padding: '0 3px', borderRadius: 3 }}>{m[3]}</code>)
    else {
      const href = m[5]
      const label = m[4]
      out.push(
        href.startsWith('https://github.com/DRYTRIX/PatternSoft') ? (
          <a
            key={key}
            href={href}
            className="focus-outline"
            style={{ color: 'var(--color-accent)' }}
            onClick={(e) => {
              e.preventDefault()
              open(href)
            }}
          >
            {label}
          </a>
        ) : (
          <Fragment key={key}>{label}</Fragment>
        ),
      )
    }
    last = re.lastIndex
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** Renders CHANGELOG-style markdown: ### headings, "- " bullets (with wrapped lines), paragraphs. */
export function ReleaseNotes({ markdown }: { markdown: string }) {
  const blocks: ReactNode[] = []
  let bullets: string[] = []
  let para: string[] = []
  const flushBullets = () => {
    if (!bullets.length) return
    const k = blocks.length
    blocks.push(
      <ul key={`ul${k}`} className="list-disc" style={{ paddingLeft: '1.25rem', margin: '0 0 var(--space-3)' }}>
        {bullets.map((b, i) => (
          <li key={i} style={{ marginBottom: 'var(--space-1)' }}>{inline(b, `li${k}-${i}`)}</li>
        ))}
      </ul>,
    )
    bullets = []
  }
  const flushPara = () => {
    if (!para.length) return
    const k = blocks.length
    blocks.push(<p key={`p${k}`} style={{ margin: '0 0 var(--space-3)' }}>{inline(para.join(' '), `p${k}`)}</p>)
    para = []
  }
  for (const raw of markdown.split('\n')) {
    const line = raw.trimEnd()
    const heading = /^#{1,6}\s+(.*)$/.exec(line)
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line)
    if (heading) {
      flushBullets()
      flushPara()
      blocks.push(
        <h4 key={`h${blocks.length}`} className="font-semibold" style={{ color: 'var(--color-text)', margin: 'var(--space-2) 0 var(--space-1)' }}>
          {heading[1].replace(/\*\*/g, '')}
        </h4>,
      )
    } else if (bullet) {
      flushPara()
      bullets.push(bullet[1])
    } else if (!line.trim()) {
      flushBullets()
      flushPara()
    } else if (bullets.length && /^\s+/.test(raw)) {
      bullets[bullets.length - 1] += ` ${line.trim()}` // wrapped bullet line
    } else {
      flushBullets()
      para.push(line.trim())
    }
  }
  flushBullets()
  flushPara()
  return <div className="text-small" style={{ color: 'var(--color-text)' }}>{blocks}</div>
}

// ─── Notice, badge, dialog ─────────────────────────────────────────────────

function primaryDownload(info: UpdateInfo) {
  if (info.download) open(info.download.asset.url)
  else open(info.latest.url)
}

/** Small card in the bottom-right corner when a newer version is out. "Later" hides it until the next start. */
export function UpdateNotice() {
  const s = useUpdateState()
  if (!shouldAnnounce(s) || s.noticeDismissed || s.dialogOpen || !s.info) return null
  const { info } = s
  return (
    <div
      className="fixed bottom-10 right-6 z-[90] panel-chrome"
      role="status"
      aria-live="polite"
      aria-label={t('Update available')}
      style={{
        width: 340,
        background: 'var(--color-surface)',
        borderRadius: 'var(--panel-radius)',
        boxShadow: 'var(--shadow-lg)',
        padding: 'var(--space-4)',
      }}
    >
      <div className="flex items-start" style={{ gap: 'var(--space-3)' }}>
        <span
          aria-hidden
          className="shrink-0 inline-flex items-center justify-center"
          style={{ width: 28, height: 28, borderRadius: 999, background: 'var(--color-accent)', color: 'white' }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 4v12M6 10l6 6 6-6M5 20h14" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-small" style={{ color: 'var(--color-text)' }}>
            {t('PatternSoft {0} is available', info.latest.version)}
          </p>
          <p className="text-xs" style={{ color: 'var(--color-text-muted)', marginTop: 2 }}>
            {t('You have')}{' '}{info.currentVersion}.{' '}
            {info.newer.length > 1 ? t('{0} updates with new features and fixes.', info.newer.length) : t('See what changed before you update.')}
          </p>
          <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-3)' }}>
            <Button size="sm" variant="primary" onClick={() => openUpdateDialog()}>
              {t("What's new")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => dismissUpdateNotice()}>
              {t('Later')}
            </Button>
          </div>
        </div>
        <button
          type="button"
          className="shrink-0 focus-outline rounded"
          aria-label={t('Close update notice')}
          title={t('Remind me next time')}
          style={{ color: 'var(--color-text-muted)', padding: 2, lineHeight: 0 }}
          onClick={() => dismissUpdateNotice()}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    </div>
  )
}

/** Stays in the top bar while an update is waiting, after the notice is put away. */
export function UpdateBadge() {
  const s = useUpdateState()
  if (!shouldAnnounce(s) || !s.info) return null
  return (
    <button
      type="button"
      className="shrink-0 inline-flex items-center text-small font-medium focus-outline"
      style={{
        gap: 6,
        padding: '4px 10px',
        borderRadius: 999,
        color: 'var(--color-accent)',
        border: '1px solid var(--color-accent)',
        background: 'transparent',
      }}
      title={t('PatternSoft {0} is available', s.info.latest.version)}
      onClick={() => openUpdateDialog()}
    >
      <span aria-hidden style={{ width: 7, height: 7, borderRadius: 999, background: 'var(--color-accent)' }} />
      {t('Update')}
    </button>
  )
}

function InstallProgress({ su }: { su: SelfUpdateState }) {
  const pct = su.total > 0 ? Math.min(100, Math.round((su.downloaded / su.total) * 100)) : null
  const label =
    su.phase === 'downloading'
      ? pct != null
        ? t('Downloading the update… {0}%', pct)
        : t('Downloading the update…')
      : su.phase === 'installing'
        ? t('Installing…')
        : t('Restarting PatternSoft…')
  return (
    <div style={{ marginBottom: 'var(--space-4)' }} role="status" aria-live="polite">
      <p className="text-xs" style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-1)' }}>
        {label}
      </p>
      <div
        role="progressbar"
        aria-label={t('Update progress')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct ?? undefined}
        style={{ height: 6, borderRadius: 999, background: 'var(--color-border-subtle)', overflow: 'hidden' }}
      >
        <div
          style={{
            height: '100%',
            width: `${su.phase === 'downloading' ? (pct ?? 15) : 100}%`,
            background: 'var(--color-accent)',
            transition: 'width 0.2s ease',
          }}
        />
      </div>
    </div>
  )
}

export function UpdateDialog({
  hasUnsaved = false,
  selfUpdate = defaultSelfUpdateTransport,
}: {
  /** Open patterns with unsaved changes: installing restarts the app, so it waits for a save. */
  hasUnsaved?: boolean
  selfUpdate?: SelfUpdateTransport
} = {}) {
  const s = useUpdateState()
  const su = useSelfUpdateState()
  useEffect(() => {
    if (s.dialogOpen) void loadSelfUpdateSupport(selfUpdate)
  }, [s.dialogOpen, selfUpdate])
  const info = s.info
  if (!info) return null
  const dl = info.download
  const busy = su.phase === 'downloading' || su.phase === 'installing' || su.phase === 'restarting'
  // In-app install, unless it just failed: then the manual download is the way out.
  const inApp = su.supported === true && su.phase !== 'error'
  return (
    <DialogShell
      open={s.dialogOpen}
      onClose={() => closeUpdateDialog()}
      maxWidth="max-w-xl"
      titleId="update-dialog-title"
      header={
        <div className="min-w-0">
          <h3 id="update-dialog-title" className="text-panel-title">
            {t('PatternSoft {0} is available', info.latest.version)}
          </h3>
          <p className="text-xs" style={{ color: 'var(--color-text-muted)', marginTop: 2 }}>
            {t('You have')}{' '}{info.currentVersion}
            {info.latest.publishedAt ? t(' · released {0}', formatDate(info.latest.publishedAt)) : ''}
          </p>
        </div>
      }
    >
      <div
        className="overflow-y-auto"
        style={{
          maxHeight: 'min(50vh, 420px)',
          border: '1px solid var(--color-border-subtle)',
          borderRadius: 'var(--input-radius)',
          padding: 'var(--space-3) var(--space-4)',
          marginBottom: 'var(--space-4)',
        }}
        tabIndex={0}
        aria-label={t("What's new")}
      >
        {info.newer.map((r) => (
          <section key={r.version} style={{ marginBottom: 'var(--space-3)' }}>
            {info.newer.length > 1 && (
              <h3 className="font-semibold text-small" style={{ color: 'var(--color-text)', marginBottom: 'var(--space-1)' }}>
                {t('Version')}{' '}{r.version}
                {r.publishedAt && (
                  <span className="font-normal" style={{ color: 'var(--color-text-muted)' }}> · {formatDate(r.publishedAt)}</span>
                )}
              </h3>
            )}
            {r.notes ? <ReleaseNotes markdown={r.notes} /> : <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>{t('Fixes and improvements.')}</p>}
          </section>
        ))}
      </div>

      {su.phase === 'error' && su.error && (
        <p className="text-xs" role="alert" style={{ color: 'var(--color-error)', marginBottom: 'var(--space-2)' }}>
          {t("Couldn't install the update: {0}", su.error)}
        </p>
      )}
      {busy ? (
        <InstallProgress su={su} />
      ) : inApp ? (
        <p className="text-xs" style={{ color: hasUnsaved ? 'var(--color-warning, var(--color-text))' : 'var(--color-text-muted)', marginBottom: 'var(--space-4)' }}>
          {hasUnsaved
            ? t('Save your open patterns first: PatternSoft restarts to finish the update.')
            : t('PatternSoft downloads the update, checks its signature, installs it and restarts. Your patterns and settings are kept.')}
        </p>
      ) : dl ? (
        <p className="text-xs" style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-4)' }}>
          {dl.howTo}
        </p>
      ) : (
        <p className="text-xs" style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-4)' }}>
          {t('Pick the download for your computer on the release page. Your patterns and settings are kept.')}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between" style={{ gap: 'var(--space-2)' }}>
        <button
          type="button"
          className="text-small focus-outline rounded"
          style={{ color: 'var(--color-text-muted)', textDecoration: 'underline', textUnderlineOffset: 2 }}
          disabled={busy}
          onClick={() => skipUpdateVersion(info.latest.version)}
        >
          {t('Skip this version')}
        </button>
        <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)' }}>
          <Button variant="secondary" disabled={busy} onClick={() => open(dl ? info.latest.url : RELEASES_PAGE)}>
            {dl ? t('Other downloads') : t('All releases')}
          </Button>
          {inApp || busy ? (
            <Button variant="primary" disabled={busy || hasUnsaved} onClick={() => void installUpdate(info.latest.version, selfUpdate)}>
              {t('Install and restart')}
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={() => {
                primaryDownload(info)
                closeUpdateDialog()
                dismissUpdateNotice()
              }}
            >
              {dl ? `${dl.label}${dl.asset.size ? ` · ${formatSize(dl.asset.size)}` : ''}` : t('Open the release page')}
            </Button>
          )}
        </div>
      </div>
    </DialogShell>
  )
}
