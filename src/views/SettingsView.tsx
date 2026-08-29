import { useEffect, useMemo, useState } from 'react'
import { useAppLayout } from '../context/AppLayoutContext'
import { useSettings, type PaperSize, type RepositorySort, type Units } from '../context/SettingsContext'
import { isTauri, listPatterns } from '../services/repository'
import { exportBulkPatterns } from '../services/bundle'
import { tauriWriteBinaryFile } from '../services/tauriBinary'
import { useStatusBarActions } from '../context/StatusBarContext'

interface ApiServerStatus {
  running: boolean
  port: number | null
  token: string | null
}

async function invokeApiServer<T = ApiServerStatus>(cmd: string): Promise<T> {
  const mod = await import('@tauri-apps/api/core')
  return await mod.invoke<T>(cmd, {})
}

function selectStyle() {
  return 'input-base px-3 py-2 text-small'
}

export function SettingsView() {
  const { theme, setTheme } = useAppLayout()
  const { settings, updateSettings, updateCanvasSettings, updateExportSettings, resetSettings } = useSettings()
  const { setMessage } = useStatusBarActions()
  const [backupBusy, setBackupBusy] = useState(false)
  const [appVersion, setAppVersion] = useState<string>(__APP_VERSION__)

  useEffect(() => {
    if (!isTauri()) return
    import('@tauri-apps/api/app')
      .then((mod) => mod.getVersion())
      .then(setAppVersion)
      .catch(() => {})
  }, [])

  const effectiveTheme = useMemo(() => {
    if (settings.theme === 'system') return theme
    return settings.theme
  }, [settings.theme, theme])

  const [apiServer, setApiServer] = useState<ApiServerStatus>({ running: false, port: null, token: null })
  const [apiServerBusy, setApiServerBusy] = useState(false)
  const [apiServerError, setApiServerError] = useState<string | null>(null)
  const [tokenRevealed, setTokenRevealed] = useState(false)

  useEffect(() => {
    if (!isTauri()) return
    invokeApiServer('ps_api_server_status').then(setApiServer).catch(() => {})
  }, [])

  return (
    <div className="flex flex-col h-full min-h-0 overflow-auto" style={{ gap: 'var(--space-4)' }}>
      <div className="flex items-start justify-between" style={{ gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div>
          <h2 className="text-window-title" style={{ color: 'var(--color-text)' }}>Settings</h2>
          <p className="text-small" style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-1)' }}>
            Preferences are saved locally on this device.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary px-3 py-2 text-small focus-outline"
          onClick={() => resetSettings()}
          title="Reset settings to defaults"
          aria-label="Reset settings to defaults"
        >
          Reset
        </button>
      </div>

      <section className="panel-chrome" style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
        <h3 className="text-panel-title" style={{ color: 'var(--color-text)', marginBottom: 'var(--space-3)' }}>Appearance</h3>
        <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-3)' }}>
          <label className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Theme
          </label>
          <select
            className={`${selectStyle()} focus-outline`}
            value={settings.theme}
            onChange={(e) => {
              const next = e.target.value as 'light' | 'dark' | 'dark-dim' | 'system'
              updateSettings({ theme: next })
              if (next === 'light' || next === 'dark' || next === 'dark-dim') setTheme(next)
            }}
            aria-label="Theme"
          >
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
            <option value="dark-dim">Dark (dim)</option>
          </select>
          <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Active: {effectiveTheme}
          </span>
        </div>
        <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-3)', paddingTop: 'var(--space-3)', borderTop: '1px solid var(--color-border-subtle)' }}>
            <input
              type="checkbox"
              className="checkbox-ds"
              checked={settings.highContrast}
              onChange={(e) => updateSettings({ highContrast: e.target.checked })}
              aria-label="High contrast mode"
            />
            High contrast mode — stronger focus outlines and borders for accessibility
          </label>
        <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
            <input
              type="checkbox"
              className="checkbox-ds"
              checked={settings.expertMode}
              onChange={(e) => updateSettings({ expertMode: e.target.checked })}
              aria-label="Expert mode"
            />
            Expert mode — show Formula draft, DXF/OBJ/EPS/PS export, and other advanced options
          </label>
      </section>

      <section className="panel-chrome" style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
        <h3 className="text-panel-title" style={{ color: 'var(--color-text)', marginBottom: 'var(--space-3)' }}>Canvas</h3>
        <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
          <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
            <input
              type="checkbox"
              className="checkbox-ds"
              checked={settings.canvas.defaultSnapToGrid}
              onChange={(e) => updateCanvasSettings({ defaultSnapToGrid: e.target.checked })}
              aria-label="Default snap to grid"
            />
            Default snap to grid
          </label>

          <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-3)' }}>
            <label className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              Snap sensitivity
            </label>
            <input
              type="range"
              min={0.5}
              max={2}
              step={0.1}
              value={settings.canvas.snapSensitivity}
              onChange={(e) => updateCanvasSettings({ snapSensitivity: Number(e.target.value) })}
              className="focus-outline"
              style={{ width: 128 }}
              aria-label="Snap sensitivity"
            />
            <span className="text-small font-mono" style={{ color: 'var(--color-text-muted)' }}>
              {settings.canvas.snapSensitivity.toFixed(1)}
            </span>
          </div>
          <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-3)' }}>
            <label className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              Grid size
            </label>
            <input
              type="number"
              min={1}
              max={200}
              value={settings.canvas.gridSize}
              onChange={(e) => updateCanvasSettings({ gridSize: Number(e.target.value) })}
              className="input-base px-3 py-2 text-small focus-outline"
              style={{ width: 112 }}
              aria-label="Grid size"
            />
            <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              (in {settings.units})
            </span>
          </div>

          <label className="flex items-center gap-2 text-small cursor-pointer">
            <input
              type="checkbox"
              className="checkbox-ds"
              checked={settings.canvas.showRulers}
              onChange={(e) => updateCanvasSettings({ showRulers: e.target.checked })}
              aria-label="Show rulers"
            />
            Show rulers
          </label>
        </div>
      </section>

      <section className="panel-chrome" style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
        <h3 className="text-panel-title" style={{ color: 'var(--color-text)', marginBottom: 'var(--space-3)' }}>Repository</h3>
        <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-3)' }}>
          <label className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Sort patterns by
          </label>
          <select
            className={`${selectStyle()} focus-outline`}
            value={settings.repositorySort}
            onChange={(e) => updateSettings({ repositorySort: e.target.value as RepositorySort })}
            aria-label="Repository sort order"
          >
            <option value="updated">Last updated</option>
            <option value="name">Name</option>
          </select>
        </div>
      </section>

      <section className="panel-chrome" style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
        <h3 className="text-panel-title" style={{ color: 'var(--color-text)', marginBottom: 'var(--space-3)' }}>Workspace</h3>
        <p className="text-small" style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-3)' }}>
          Optional folder for storing project files on desktop. This makes it easy to sync/backup using OneDrive/Dropbox/Git.
        </p>
        <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
          <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)' }}>
            <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              Folder
            </span>
            <span className="text-small font-mono truncate" title={settings.workspaceDir ?? ''} style={{ color: 'var(--color-text)' }}>
              {settings.workspaceDir ?? 'Not set'}
            </span>
          </div>
          <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)' }}>
            <button
              type="button"
              className="btn-secondary px-3 py-2 text-small focus-outline"
              disabled={!isTauri()}
              onClick={async () => {
                if (!isTauri()) return
                const mod = await import('@tauri-apps/api/core')
                const picked = await mod.invoke<string | null>('ps_pick_workspace_dir', {})
                if (typeof picked === 'string' && picked.trim()) {
                  updateSettings({ workspaceDir: picked })
                }
              }}
              title={isTauri() ? 'Choose workspace folder' : 'Workspace folder selection is only available in the desktop app'}
            >
              Choose folder
            </button>
            <button
              type="button"
              className="btn-secondary px-3 py-2 text-small focus-outline"
              disabled={!settings.workspaceDir}
              onClick={() => updateSettings({ workspaceDir: null })}
              title="Clear workspace folder"
            >
              Clear
            </button>
          </div>
          <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            Repository metadata still lives locally; files in the workspace are for portability and external sync.
          </p>
        </div>
      </section>

      <section className="panel-chrome" style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
        <h3 className="text-panel-title" style={{ color: 'var(--color-text)', marginBottom: 'var(--space-3)' }}>Local API (PLM/ERP integration)</h3>
        <p className="text-small" style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-3)' }}>
          Off by default. When started, exposes read-only pattern data at <code>http://127.0.0.1:&lt;port&gt;</code> —
          never a network-routable address — for a PLM/ERP system to poll: <code>GET /patterns</code> (id, name,
          type, last updated) and <code>GET /patterns/:id</code> (the full record). Every request needs the bearer
          token below in an <code>Authorization: Bearer &lt;token&gt;</code> header. A fresh token is generated each
          time the server starts and is never written to disk.
        </p>
        {!isTauri() ? (
          <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Only available in the desktop app.
          </p>
        ) : (
          <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
            <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-3)' }}>
              <span className="text-small" style={{ color: apiServer.running ? 'var(--color-success)' : 'var(--color-text-muted)' }}>
                {apiServer.running ? `Running on port ${apiServer.port}` : 'Stopped'}
              </span>
              <button
                type="button"
                className="btn-secondary px-3 py-2 text-small focus-outline"
                disabled={apiServerBusy}
                onClick={async () => {
                  setApiServerBusy(true)
                  setApiServerError(null)
                  try {
                    const next = await invokeApiServer(apiServer.running ? 'ps_api_server_stop' : 'ps_api_server_start')
                    setApiServer(apiServer.running ? { running: false, port: null, token: null } : next)
                    setTokenRevealed(false)
                  } catch (e) {
                    setApiServerError(e instanceof Error ? e.message : 'Failed to change server state')
                  } finally {
                    setApiServerBusy(false)
                  }
                }}
              >
                {apiServer.running ? 'Stop server' : 'Start server'}
              </button>
              {apiServer.running && (
                <button
                  type="button"
                  className="btn-secondary px-3 py-2 text-small focus-outline"
                  disabled={apiServerBusy}
                  onClick={async () => {
                    setApiServerBusy(true)
                    setApiServerError(null)
                    try {
                      await invokeApiServer('ps_api_server_stop')
                      const next = await invokeApiServer('ps_api_server_start')
                      setApiServer(next)
                      setTokenRevealed(false)
                    } catch (e) {
                      setApiServerError(e instanceof Error ? e.message : 'Failed to rotate token')
                    } finally {
                      setApiServerBusy(false)
                    }
                  }}
                  title="Stop and restart the server with a new token"
                >
                  Rotate token
                </button>
              )}
            </div>
            {apiServer.running && apiServer.token && (
              <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)' }}>
                <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>Token</span>
                <span className="text-small font-mono" style={{ color: 'var(--color-text)' }}>
                  {tokenRevealed ? apiServer.token : '•'.repeat(20)}
                </span>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-xs"
                  onClick={() => setTokenRevealed((v) => !v)}
                >
                  {tokenRevealed ? 'Hide' : 'Reveal'}
                </button>
                <button
                  type="button"
                  className="btn-secondary px-2 py-1 text-xs"
                  onClick={() => navigator.clipboard?.writeText(apiServer.token ?? '')}
                >
                  Copy
                </button>
              </div>
            )}
            {apiServerError && (
              <p className="text-small" style={{ color: 'var(--color-error)' }}>{apiServerError}</p>
            )}
          </div>
        )}
      </section>

      <section className="panel-chrome" style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
        <h3 className="text-panel-title" style={{ color: 'var(--color-text)', marginBottom: 'var(--space-3)' }}>Templates</h3>
        <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
          <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Add one or more template locations. Web paths should point to a folder containing a <code>manifest.json</code>.
            Desktop folders can be added using <code>file:</code> (e.g. <code>file:C:\\PatternSoft\\templates</code>).
          </p>

          <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
            {settings.templateLocations.map((loc, idx) => (
              <div key={idx} className="flex items-center" style={{ gap: 'var(--space-2)' }}>
                <input
                  type="text"
                  value={loc}
                  onChange={(e) => {
                    const next = [...settings.templateLocations]
                    next[idx] = e.target.value
                    updateSettings({ templateLocations: next })
                  }}
                  className="input-base flex-1 min-w-0 px-3 py-2 text-small focus-outline"
                  placeholder={idx === 0 ? 'templates' : 'https://example.com/templates'}
                  aria-label={`Template location ${idx + 1}`}
                />
                <button
                  type="button"
                  className="btn-secondary px-3 py-2 text-small focus-outline"
                  onClick={() => {
                    const next = settings.templateLocations.filter((_, i) => i !== idx)
                    updateSettings({ templateLocations: next })
                  }}
                  title="Remove template location"
                  aria-label="Remove template location"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div>
            <button
              type="button"
              className="btn-secondary px-3 py-2 text-small focus-outline"
              onClick={() => updateSettings({ templateLocations: [...settings.templateLocations, ''] })}
              aria-label="Add template location"
            >
              Add location
            </button>
          </div>
        </div>
      </section>

      <section className="panel-chrome" style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
        <h3 className="text-panel-title" style={{ color: 'var(--color-text)', marginBottom: 'var(--space-3)' }}>Export</h3>
        <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
          <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-3)' }}>
            <label className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              Paper size
            </label>
            <select
              className={`${selectStyle()} focus-outline`}
              value={settings.export.paperSize}
              onChange={(e) => updateExportSettings({ paperSize: e.target.value as PaperSize })}
              aria-label="Paper size"
            >
              <option value="A4">A4</option>
              <option value="Letter">Letter</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-3)' }}>
            <label className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              Scale
            </label>
            <input
              type="number"
              min={10}
              max={500}
              value={settings.export.scalePercent}
              onChange={(e) => updateExportSettings({ scalePercent: Number(e.target.value) })}
              className="input-base px-3 py-2 text-small focus-outline"
              style={{ width: 112 }}
              aria-label="Scale percent"
            />
            <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>%</span>
          </div>
        </div>
      </section>

      <section className="panel-chrome" style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
        <h3 className="text-panel-title" style={{ color: 'var(--color-text)', marginBottom: 'var(--space-3)' }}>Units</h3>
        <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-3)' }}>
          <label className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Preferred units
          </label>
          <select
            className={`${selectStyle()} focus-outline`}
            value={settings.units}
            onChange={(e) => updateSettings({ units: e.target.value as Units })}
            aria-label="Preferred units"
          >
            <option value="mm">mm</option>
            <option value="cm">cm</option>
            <option value="in">in</option>
          </select>
        </div>
      </section>

      <section className="panel-chrome" style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
        <h3 className="text-panel-title" style={{ color: 'var(--color-text)', marginBottom: 'var(--space-3)' }}>Backup</h3>
        <p className="text-small" style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-3)' }}>
          Export every saved pattern as a single bundle — a quick way to back up your whole library
          before an upgrade or a move to a new machine. For exporting just a few patterns, use the
          selection tools in the repository instead.
        </p>
        <button
          type="button"
          className="btn-secondary px-3 py-2 text-small focus-outline"
          disabled={backupBusy}
          onClick={async () => {
            setBackupBusy(true)
            try {
              const all = await listPatterns()
              if (!all.length) {
                setMessage('No patterns to back up yet.', 2500)
                return
              }
              const bytes = await exportBulkPatterns(all)
              const filename = `patternsoft-backup-${Date.now()}.zip`
              if (isTauri()) {
                const { save } = await import('@tauri-apps/plugin-dialog')
                const path = await save({ defaultPath: filename, filters: [{ name: 'ZIP', extensions: ['zip'] }] })
                if (path) {
                  await tauriWriteBinaryFile(path, bytes)
                  setMessage(`Backed up ${all.length} pattern(s).`, 2500)
                }
              } else {
                const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: 'application/zip' })
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = filename
                a.click()
                URL.revokeObjectURL(url)
                setMessage(`Backed up ${all.length} pattern(s).`, 2500)
              }
            } catch (e) {
              setMessage(e instanceof Error ? e.message : 'Backup failed', 3500)
            } finally {
              setBackupBusy(false)
            }
          }}
        >
          {backupBusy ? 'Backing up…' : 'Back up all patterns'}
        </button>
      </section>

      <section className="panel-chrome" style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-8)' }}>
        <h3 className="text-panel-title" style={{ color: 'var(--color-text)', marginBottom: 'var(--space-3)' }}>About</h3>
        <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
          <p>PatternSoft version {appVersion}</p>
          <p style={{ marginTop: 'var(--space-1)' }}>
            Licensed under{' '}
            <a
              href="https://github.com/DRYTRIX/PatternSoft/blob/main/LICENSE"
              target="_blank"
              rel="noreferrer"
              className="focus-outline"
              style={{ color: 'var(--color-accent)' }}
            >
              MIT
            </a>
            . Source, issues, and releases on{' '}
            <a
              href="https://github.com/DRYTRIX/PatternSoft"
              target="_blank"
              rel="noreferrer"
              className="focus-outline"
              style={{ color: 'var(--color-accent)' }}
            >
              GitHub
            </a>
            .
          </p>
        </div>
      </section>
    </div>
  )
}

