import { useEffect, useMemo, useState } from 'react'
import { useAppLayout } from '../context/AppLayoutContext'
import {
  useSettings,
  type PaperSize,
  type RepositorySort,
  type Units,
} from '../context/SettingsContext'
import { isTauri, listPatterns } from '../services/repository'
import { exportBulkPatterns } from '../services/bundle'
import { describeRestore, restoreBackup } from '../services/backupRestore'
import { loadBodyProfiles } from '../services/blocks/bodyMeasurements'
import { tauriReadBinaryFile } from '../services/tauriBinary'
import { tauriWriteBinaryFile } from '../services/tauriBinary'
import { useStatusBarActions } from '../context/StatusBarContext'
import { Button } from '../ui/Button'
import { UpdateCheckControls } from '../components/UpdateCheckControls'
import { LengthInput } from '../ui/LengthInput'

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
  const {
    settings,
    updateSettings,
    updateCanvasSettings,
    updateExportSettings,
    resetSettings,
  } = useSettings()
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

  const [apiServer, setApiServer] = useState<ApiServerStatus>({
    running: false,
    port: null,
    token: null,
  })
  const [apiServerBusy, setApiServerBusy] = useState(false)
  const [apiServerError, setApiServerError] = useState<string | null>(null)
  const [tokenRevealed, setTokenRevealed] = useState(false)

  useEffect(() => {
    if (!isTauri()) return
    invokeApiServer('ps_api_server_status')
      .then(setApiServer)
      .catch(() => {})
  }, [])

  return (
    <div
      className="flex flex-col h-full min-h-0 overflow-auto"
      style={{ gap: 'var(--space-4)' }}
    >
      <div style={{ width: '100%', maxWidth: 880, margin: '0 auto' }}>
        <div
          className="flex items-start justify-between"
          style={{ gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}
        >
          <div>
            <h2
              className="text-window-title"
              style={{ color: 'var(--color-text)' }}
            >
              Settings
            </h2>
            <p
              className="text-small"
              style={{
                color: 'var(--color-text-muted)',
                marginTop: 'var(--space-1)',
              }}
            >
              Preferences are saved locally on this device.
            </p>
          </div>
          <Button
            onClick={() => resetSettings()}
            title="Reset settings to defaults"
            aria-label="Reset settings to defaults"
          >
            Reset
          </Button>
        </div>

        <section
          className="panel-chrome"
          style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}
        >
          <h3
            className="text-panel-title"
            style={{
              color: 'var(--color-text)',
              marginBottom: 'var(--space-1)',
            }}
          >
            Measuring and printing
          </h3>
          <p
            className="text-small"
            style={{
              color: 'var(--color-text-muted)',
              marginBottom: 'var(--space-3)',
            }}
          >
            Used everywhere you type or read a length: measurements, seam
            allowances, fabric needed.
          </p>
          <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
            <div
              className="flex flex-wrap items-center"
              style={{ gap: 'var(--space-3)' }}
            >
              <span
                className="text-small"
                style={{ color: 'var(--color-text-muted)', width: 96 }}
              >
                Units
              </span>
              <div
                className="flex flex-wrap"
                style={{ gap: 6 }}
                role="radiogroup"
                aria-label="Preferred units"
              >
                {(
                  [
                    ['cm', 'Centimetres'],
                    ['mm', 'Millimetres'],
                    ['in', 'Inches'],
                  ] as [Units, string][]
                ).map(([u, label]) => (
                  <button
                    key={u}
                    type="button"
                    role="radio"
                    aria-checked={settings.units === u}
                    aria-pressed={settings.units === u}
                    className="toggle-chip"
                    onClick={() => updateSettings({ units: u })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div
              className="flex flex-wrap items-center"
              style={{ gap: 'var(--space-3)' }}
            >
              <label
                className="text-small"
                style={{ color: 'var(--color-text-muted)', width: 96 }}
                htmlFor="settings-paper"
              >
                Printer paper
              </label>
              <select
                id="settings-paper"
                className={`${selectStyle()} focus-outline`}
                value={settings.export.paperSize}
                onChange={(e) =>
                  updateExportSettings({
                    paperSize: e.target.value as PaperSize,
                  })
                }
                aria-label="Paper size"
              >
                <option value="A4">A4 (home printer)</option>
                <option value="Letter">US Letter (home printer)</option>
                <option value="A1">A1 (copy shop)</option>
                <option value="A0">A0 (copy shop)</option>
              </select>
            </div>
            <div
              className="flex flex-wrap items-center"
              style={{ gap: 'var(--space-3)' }}
            >
              <label
                className="text-small"
                style={{ color: 'var(--color-text-muted)', width: 96 }}
                htmlFor="settings-scale"
              >
                Print scale
              </label>
              <input
                id="settings-scale"
                type="number"
                min={10}
                max={500}
                value={settings.export.scalePercent}
                onChange={(e) =>
                  updateExportSettings({ scalePercent: Number(e.target.value) })
                }
                className="input-base px-3 py-2 text-small focus-outline"
                style={{ width: 90 }}
                aria-label="Scale percent"
              />
              <span
                className="text-small"
                style={{ color: 'var(--color-text-muted)' }}
              >
                %{' '}
                {settings.export.scalePercent !== 100 && (
                  <strong style={{ color: 'var(--color-warning, #b45309)' }}>
                    · patterns print at 100% to be the right size
                  </strong>
                )}
              </span>
            </div>
          </div>
        </section>

        <section
          className="panel-chrome"
          style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}
        >
          <h3
            className="text-panel-title"
            style={{
              color: 'var(--color-text)',
              marginBottom: 'var(--space-3)',
            }}
          >
            Appearance
          </h3>
          <div
            className="flex flex-wrap items-center"
            style={{ gap: 'var(--space-3)' }}
          >
            <label
              className="text-small"
              style={{ color: 'var(--color-text-muted)' }}
            >
              Theme
            </label>
            <select
              className={`${selectStyle()} focus-outline`}
              value={settings.theme}
              onChange={(e) => {
                const next = e.target.value as
                  'light' | 'dark' | 'dark-dim' | 'system'
                updateSettings({ theme: next })
                if (next === 'light' || next === 'dark' || next === 'dark-dim')
                  setTheme(next)
              }}
              aria-label="Theme"
            >
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="dark-dim">Dark (dim)</option>
            </select>
            <span
              className="text-small"
              style={{ color: 'var(--color-text-muted)' }}
            >
              Active: {effectiveTheme}
            </span>
          </div>
          <label
            className="flex items-center text-small cursor-pointer"
            style={{
              gap: 'var(--space-2)',
              marginTop: 'var(--space-3)',
              paddingTop: 'var(--space-3)',
              borderTop: '1px solid var(--color-border-subtle)',
            }}
          >
            <input
              type="checkbox"
              className="checkbox-ds"
              checked={settings.highContrast}
              onChange={(e) =>
                updateSettings({ highContrast: e.target.checked })
              }
              aria-label="High contrast mode"
            />
            High contrast mode — stronger focus outlines and borders for
            accessibility
          </label>
          <label
            className="flex items-center text-small cursor-pointer"
            style={{ gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}
          >
            <input
              type="checkbox"
              className="checkbox-ds"
              checked={settings.expertMode}
              onChange={(e) => updateSettings({ expertMode: e.target.checked })}
              aria-label="Expert mode"
            />
            Expert mode — show Formula draft, DXF/OBJ/EPS/PS export, and other
            advanced options
          </label>
        </section>

        <section
          className="panel-chrome"
          style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}
        >
          <h3
            className="text-panel-title"
            style={{
              color: 'var(--color-text)',
              marginBottom: 'var(--space-3)',
            }}
          >
            Drawing
          </h3>
          <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
            <label
              className="flex items-center text-small cursor-pointer"
              style={{ gap: 'var(--space-2)' }}
            >
              <input
                type="checkbox"
                className="checkbox-ds"
                checked={settings.canvas.defaultSnapToGrid}
                onChange={(e) =>
                  updateCanvasSettings({ defaultSnapToGrid: e.target.checked })
                }
                aria-label="Default snap to grid"
              />
              Default snap to grid
            </label>

            <div
              className="flex flex-wrap items-center"
              style={{ gap: 'var(--space-3)' }}
            >
              <label
                className="text-small"
                style={{ color: 'var(--color-text-muted)' }}
              >
                Snap sensitivity
              </label>
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.1}
                value={settings.canvas.snapSensitivity}
                onChange={(e) =>
                  updateCanvasSettings({
                    snapSensitivity: Number(e.target.value),
                  })
                }
                className="focus-outline"
                style={{ width: 128 }}
                aria-label="Snap sensitivity"
              />
              <span
                className="text-small font-mono"
                style={{ color: 'var(--color-text-muted)' }}
              >
                {settings.canvas.snapSensitivity.toFixed(1)}
              </span>
            </div>
            <div
              className="flex flex-wrap items-center"
              style={{ gap: 'var(--space-3)' }}
            >
              <label
                className="text-small"
                style={{ color: 'var(--color-text-muted)' }}
              >
                Grid size
              </label>
              <LengthInput
                valueMm={settings.canvas.gridSize}
                units={settings.units}
                minMm={1}
                width={112}
                ariaLabel="Grid size"
                onCommit={(mm) =>
                  updateCanvasSettings({
                    gridSize: Math.min(200, Math.max(1, mm)),
                  })
                }
              />
              <span
                className="text-xs"
                style={{ color: 'var(--color-text-muted)' }}
              >
                Points snap to this when snap to grid is on.
              </span>
            </div>

            <label className="flex items-center gap-2 text-small cursor-pointer">
              <input
                type="checkbox"
                className="checkbox-ds"
                checked={settings.canvas.showRulers}
                onChange={(e) =>
                  updateCanvasSettings({ showRulers: e.target.checked })
                }
                aria-label="Show rulers"
              />
              Show rulers
            </label>
          </div>
        </section>

        <section
          className="panel-chrome"
          style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}
        >
          <h3
            className="text-panel-title"
            style={{
              color: 'var(--color-text)',
              marginBottom: 'var(--space-3)',
            }}
          >
            Your patterns
          </h3>
          <div
            className="flex flex-wrap items-center"
            style={{ gap: 'var(--space-3)' }}
          >
            <label
              className="text-small"
              style={{ color: 'var(--color-text-muted)' }}
            >
              Sort patterns by
            </label>
            <select
              className={`${selectStyle()} focus-outline`}
              value={settings.repositorySort}
              onChange={(e) =>
                updateSettings({
                  repositorySort: e.target.value as RepositorySort,
                })
              }
              aria-label="Repository sort order"
            >
              <option value="updated">Last updated</option>
              <option value="name">Name</option>
            </select>
          </div>
        </section>

        <section
          className="panel-chrome"
          style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}
        >
          <h3
            className="text-panel-title"
            style={{
              color: 'var(--color-text)',
              marginBottom: 'var(--space-3)',
            }}
          >
            Workspace
          </h3>
          <p
            className="text-small"
            style={{
              color: 'var(--color-text-muted)',
              marginBottom: 'var(--space-3)',
            }}
          >
            Optional: also keep a file of each pattern in a folder you choose, for example a
            Dropbox or OneDrive folder, so it is copied to your other computers.
            {!isTauri() && ' Only in the desktop app.'}
          </p>
          <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
            <div
              className="flex flex-wrap items-center"
              style={{ gap: 'var(--space-2)' }}
            >
              <span
                className="text-small"
                style={{ color: 'var(--color-text-muted)' }}
              >
                Folder
              </span>
              <span
                className="text-small font-mono truncate"
                title={settings.workspaceDir ?? ''}
                style={{ color: 'var(--color-text)' }}
              >
                {settings.workspaceDir ?? 'None chosen'}
              </span>
            </div>
            <div
              className="flex flex-wrap items-center"
              style={{ gap: 'var(--space-2)' }}
            >
              <Button
                disabled={!isTauri()}
                onClick={async () => {
                  if (!isTauri()) return
                  const mod = await import('@tauri-apps/api/core')
                  const picked = await mod.invoke<string | null>(
                    'ps_pick_workspace_dir',
                    {}
                  )
                  if (typeof picked === 'string' && picked.trim()) {
                    updateSettings({ workspaceDir: picked })
                  }
                }}
                title={
                  isTauri()
                    ? 'Choose workspace folder'
                    : 'Workspace folder selection is only available in the desktop app'
                }
              >
                Choose folder
              </Button>
              <Button
                disabled={!settings.workspaceDir}
                onClick={() => updateSettings({ workspaceDir: null })}
                title="Clear workspace folder"
              >
                Clear
              </Button>
            </div>
            <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              Your patterns stay in the app either way; the folder holds extra copies.
            </p>
          </div>
        </section>

        <section
          className="panel-chrome"
          style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}
        >
          <h3
            className="text-panel-title"
            style={{
              color: 'var(--color-text)',
              marginBottom: 'var(--space-3)',
            }}
          >
            Backup
          </h3>
          <p
            className="text-small"
            style={{
              color: 'var(--color-text-muted)',
              marginBottom: 'var(--space-3)',
            }}
          >
            Save every pattern and everyone’s measurements in one file. Keep it
            somewhere safe (a USB stick, cloud drive) and use Restore on a new
            computer. Restoring never overwrites newer work.
          </p>
          <Button
            disabled={backupBusy}
            onClick={async () => {
              setBackupBusy(true)
              try {
                const all = await listPatterns()
                const people = loadBodyProfiles()
                if (!all.length && !people.length) {
                  setMessage('Nothing to back up yet.', 2500)
                  return
                }
                const bytes = await exportBulkPatterns(all, people)
                const what = `${all.length} pattern${all.length === 1 ? '' : 's'}${people.length ? ` and ${people.length} ${people.length === 1 ? 'person' : 'people'}’s measurements` : ''}`
                const filename = `patternsoft-backup-${Date.now()}.zip`
                if (isTauri()) {
                  const { save } = await import('@tauri-apps/plugin-dialog')
                  const path = await save({
                    defaultPath: filename,
                    filters: [{ name: 'ZIP', extensions: ['zip'] }],
                  })
                  if (path) {
                    await tauriWriteBinaryFile(path, bytes)
                    setMessage(`Backed up ${what}.`, 3000)
                  }
                } else {
                  const blob = new Blob(
                    [
                      bytes.buffer.slice(
                        bytes.byteOffset,
                        bytes.byteOffset + bytes.byteLength
                      ) as ArrayBuffer,
                    ],
                    { type: 'application/zip' }
                  )
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement('a')
                  a.href = url
                  a.download = filename
                  a.click()
                  URL.revokeObjectURL(url)
                  setMessage(`Backed up ${what}.`, 3000)
                }
              } catch (e) {
                setMessage(
                  e instanceof Error ? e.message : 'Backup failed',
                  3500
                )
              } finally {
                setBackupBusy(false)
              }
            }}
          >
            {backupBusy ? 'Backing up…' : 'Back up everything'}
          </Button>
          <Button
            variant="secondary"
            disabled={backupBusy}
            style={{ marginLeft: 'var(--space-2)' }}
            onClick={async () => {
              const run = async (bytes: Uint8Array) => {
                setBackupBusy(true)
                try {
                  setMessage(describeRestore(await restoreBackup(bytes)), 5000)
                } catch (e) {
                  setMessage(e instanceof Error ? e.message : 'Could not read that backup.', 4000)
                } finally {
                  setBackupBusy(false)
                }
              }
              if (isTauri()) {
                const { open } = await import('@tauri-apps/plugin-dialog')
                const path = await open({ multiple: false, filters: [{ name: 'Backup', extensions: ['zip'] }] })
                if (typeof path === 'string') await run(await tauriReadBinaryFile(path))
              } else {
                const input = document.createElement('input')
                input.type = 'file'
                input.accept = '.zip,application/zip'
                input.onchange = async () => {
                  const f = input.files?.[0]
                  if (f) await run(new Uint8Array(await f.arrayBuffer()))
                }
                input.click()
              }
            }}
          >
            Restore from backup…
          </Button>
        </section>

        {settings.expertMode ? (
          <>
            <section
              className="panel-chrome"
              style={{
                padding: 'var(--space-4)',
                marginBottom: 'var(--space-4)',
              }}
            >
              <h3
                className="text-panel-title"
                style={{
                  color: 'var(--color-text)',
                  marginBottom: 'var(--space-3)',
                }}
              >
                Templates
              </h3>
              <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
                <p
                  className="text-small"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  Add one or more template locations. Web paths should point to
                  a folder containing a <code>manifest.json</code>. Desktop
                  folders can be added using <code>file:</code> (e.g.{' '}
                  <code>file:C:\\PatternSoft\\templates</code>).
                </p>

                <div
                  className="flex flex-col"
                  style={{ gap: 'var(--space-2)' }}
                >
                  {settings.templateLocations.map((loc, idx) => (
                    <div
                      key={idx}
                      className="flex items-center"
                      style={{ gap: 'var(--space-2)' }}
                    >
                      <input
                        type="text"
                        value={loc}
                        onChange={(e) => {
                          const next = [...settings.templateLocations]
                          next[idx] = e.target.value
                          updateSettings({ templateLocations: next })
                        }}
                        className="input-base flex-1 min-w-0 px-3 py-2 text-small focus-outline"
                        placeholder={
                          idx === 0
                            ? 'templates'
                            : 'https://example.com/templates'
                        }
                        aria-label={`Template location ${idx + 1}`}
                      />
                      <Button
                        onClick={() => {
                          const next = settings.templateLocations.filter(
                            (_, i) => i !== idx
                          )
                          updateSettings({ templateLocations: next })
                        }}
                        title="Remove template location"
                        aria-label="Remove template location"
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                </div>

                <div>
                  <Button
                    onClick={() =>
                      updateSettings({
                        templateLocations: [...settings.templateLocations, ''],
                      })
                    }
                    aria-label="Add template location"
                  >
                    Add location
                  </Button>
                </div>
              </div>
            </section>

            <section
              className="panel-chrome"
              style={{
                padding: 'var(--space-4)',
                marginBottom: 'var(--space-4)',
              }}
            >
              <h3
                className="text-panel-title"
                style={{
                  color: 'var(--color-text)',
                  marginBottom: 'var(--space-3)',
                }}
              >
                Local API (PLM/ERP integration)
              </h3>
              <p
                className="text-small"
                style={{
                  color: 'var(--color-text-muted)',
                  marginBottom: 'var(--space-3)',
                }}
              >
                Off by default. When started, exposes read-only pattern data at{' '}
                <code>http://127.0.0.1:&lt;port&gt;</code> — never a
                network-routable address — for a PLM/ERP system to poll:{' '}
                <code>GET /patterns</code> (id, name, type, last updated) and{' '}
                <code>GET /patterns/:id</code> (the full record). Every request
                needs the bearer token below in an{' '}
                <code>Authorization: Bearer &lt;token&gt;</code> header. A fresh
                token is generated each time the server starts and is never
                written to disk.
              </p>
              {!isTauri() ? (
                <p
                  className="text-small"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  Only available in the desktop app.
                </p>
              ) : (
                <div
                  className="flex flex-col"
                  style={{ gap: 'var(--space-2)' }}
                >
                  <div
                    className="flex flex-wrap items-center"
                    style={{ gap: 'var(--space-3)' }}
                  >
                    <span
                      className="text-small"
                      style={{
                        color: apiServer.running
                          ? 'var(--color-success)'
                          : 'var(--color-text-muted)',
                      }}
                    >
                      {apiServer.running
                        ? `Running on port ${apiServer.port}`
                        : 'Stopped'}
                    </span>
                    <Button
                      disabled={apiServerBusy}
                      onClick={async () => {
                        setApiServerBusy(true)
                        setApiServerError(null)
                        try {
                          const next = await invokeApiServer(
                            apiServer.running
                              ? 'ps_api_server_stop'
                              : 'ps_api_server_start'
                          )
                          setApiServer(
                            apiServer.running
                              ? { running: false, port: null, token: null }
                              : next
                          )
                          setTokenRevealed(false)
                        } catch (e) {
                          setApiServerError(
                            e instanceof Error
                              ? e.message
                              : 'Failed to change server state'
                          )
                        } finally {
                          setApiServerBusy(false)
                        }
                      }}
                    >
                      {apiServer.running ? 'Stop server' : 'Start server'}
                    </Button>
                    {apiServer.running && (
                      <Button
                        disabled={apiServerBusy}
                        onClick={async () => {
                          setApiServerBusy(true)
                          setApiServerError(null)
                          try {
                            await invokeApiServer('ps_api_server_stop')
                            const next = await invokeApiServer(
                              'ps_api_server_start'
                            )
                            setApiServer(next)
                            setTokenRevealed(false)
                          } catch (e) {
                            setApiServerError(
                              e instanceof Error
                                ? e.message
                                : 'Failed to rotate token'
                            )
                          } finally {
                            setApiServerBusy(false)
                          }
                        }}
                        title="Stop and restart the server with a new token"
                      >
                        Rotate token
                      </Button>
                    )}
                  </div>
                  {apiServer.running && apiServer.token && (
                    <div
                      className="flex flex-wrap items-center"
                      style={{ gap: 'var(--space-2)' }}
                    >
                      <span
                        className="text-small"
                        style={{ color: 'var(--color-text-muted)' }}
                      >
                        Token
                      </span>
                      <span
                        className="text-small font-mono"
                        style={{ color: 'var(--color-text)' }}
                      >
                        {tokenRevealed ? apiServer.token : '•'.repeat(20)}
                      </span>
                      <Button
                        size="sm"
                        onClick={() => setTokenRevealed((v) => !v)}
                      >
                        {tokenRevealed ? 'Hide' : 'Reveal'}
                      </Button>
                      <Button
                        size="sm"
                        onClick={() =>
                          navigator.clipboard?.writeText(apiServer.token ?? '')
                        }
                      >
                        Copy
                      </Button>
                    </div>
                  )}
                  {apiServerError && (
                    <p
                      className="text-small"
                      style={{ color: 'var(--color-error)' }}
                    >
                      {apiServerError}
                    </p>
                  )}
                </div>
              )}
            </section>
          </>
        ) : (
          <p
            className="text-small"
            style={{
              color: 'var(--color-text-muted)',
              marginBottom: 'var(--space-4)',
            }}
          >
            Template folders and the local API for production systems appear
            when Expert mode (under Appearance) is on.
          </p>
        )}

        <section
          className="panel-chrome"
          style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}
          aria-labelledby="settings-privacy"
        >
          <h3
            id="settings-privacy"
            className="text-panel-title"
            style={{
              color: 'var(--color-text)',
              marginBottom: 'var(--space-3)',
            }}
          >
            Privacy
          </h3>
          <label
            className="flex items-start text-small cursor-pointer"
            style={{ gap: 'var(--space-2)' }}
          >
            <input
              type="checkbox"
              className="checkbox-ds"
              style={{ marginTop: 2 }}
              checked={settings.shareUsageStats}
              onChange={(e) => updateSettings({ shareUsageStats: e.target.checked })}
              aria-label="Share anonymous usage statistics"
            />
            <span>
              <span style={{ color: 'var(--color-text)' }}>Share anonymous usage statistics</span>
              <span className="block" style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-1)' }}>
                Once a day the desktop app sends a random install number, the app version, your
                operating system, your units, roughly how many patterns you have, and which
                garments, exports and tools you used this month. Never your patterns,
                measurements, names or files. It helps decide what to improve next.{' '}
                <a
                  href="https://github.com/DRYTRIX/PatternSoft/blob/main/docs/privacy.md"
                  target="_blank"
                  rel="noreferrer"
                  className="focus-outline"
                  style={{ color: 'var(--color-accent)' }}
                >
                  Exactly what is sent
                </a>
              </span>
            </span>
          </label>
        </section>

        <section
          className="panel-chrome"
          style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-8)' }}
        >
          <h3
            className="text-panel-title"
            style={{
              color: 'var(--color-text)',
              marginBottom: 'var(--space-3)',
            }}
          >
            About
          </h3>
          <div
            className="text-small"
            style={{ color: 'var(--color-text-muted)' }}
          >
            <p>PatternSoft version {appVersion}</p>
            <UpdateCheckControls />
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
    </div>
  )
}
