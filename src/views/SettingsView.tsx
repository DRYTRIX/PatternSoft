import { useMemo } from 'react'
import { useAppLayout } from '../context/AppLayoutContext'
import { useSettings, type PaperSize, type RepositorySort, type Units } from '../context/SettingsContext'
import { isTauri } from '../services/repository'
import { useTranslation } from 'react-i18next'

function selectStyle() {
  return 'input-base px-3 py-2 text-small'
}

export function SettingsView() {
  const { theme, setTheme } = useAppLayout()
  const { settings, updateSettings, updateCanvasSettings, updateExportSettings, resetSettings } = useSettings()
  const { t } = useTranslation()

  const effectiveTheme = useMemo(() => {
    if (settings.theme === 'system') return theme
    return settings.theme
  }, [settings.theme, theme])

  return (
    <div className="flex flex-col h-full min-h-0 overflow-auto">
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h2 className="text-window-title">{t('settings.title')}</h2>
          <p className="text-small mt-1" style={{ color: 'var(--color-text-muted)' }}>
            Preferences are saved locally on this device.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary px-3 py-2 text-small"
          onClick={() => resetSettings()}
          title="Reset settings to defaults"
        >
          Reset
        </button>
      </div>

      <section className="panel-chrome p-4 mb-4">
        <h3 className="text-panel-title mb-3">Appearance</h3>
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Theme
          </label>
          <select
            className={selectStyle()}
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
        <label className="flex items-center gap-2 text-small cursor-pointer mt-3 pt-3 border-t" style={{ borderColor: 'var(--color-border-subtle)' }}>
            <input
              type="checkbox"
              className="checkbox-ds"
              checked={settings.highContrast}
              onChange={(e) => updateSettings({ highContrast: e.target.checked })}
              aria-label="High contrast mode"
            />
            High contrast mode — stronger focus outlines and borders for accessibility
          </label>
        <label className="flex items-center gap-2 text-small cursor-pointer mt-2">
            <input
              type="checkbox"
              className="checkbox-ds"
              checked={settings.expertMode}
              onChange={(e) => updateSettings({ expertMode: e.target.checked })}
              aria-label="Expert mode"
            />
            Expert mode — show Formula draft, DXF/OBJ/EPS/PS export, and other advanced options
          </label>
        <div className="flex flex-wrap items-center gap-3 mt-3 pt-3 border-t" style={{ borderColor: 'var(--color-border-subtle)' }}>
          <label className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            {t('settings.language')}
          </label>
          <select
            className={selectStyle()}
            value={settings.language}
            onChange={(e) => updateSettings({ language: e.target.value })}
            aria-label={t('settings.language')}
          >
            <option value="en">English</option>
            <option value="nl">Nederlands (fallback)</option>
            <option value="de">Deutsch (fallback)</option>
            <option value="fr">Français (fallback)</option>
          </select>
        </div>
      </section>

      <section className="panel-chrome p-4 mb-4">
        <h3 className="text-panel-title mb-3">Canvas</h3>
        <div className="flex flex-col gap-3">
          <label className="flex items-center gap-2 text-small cursor-pointer">
            <input
              type="checkbox"
              className="checkbox-ds"
              checked={settings.canvas.defaultSnapToGrid}
              onChange={(e) => updateCanvasSettings({ defaultSnapToGrid: e.target.checked })}
              aria-label="Default snap to grid"
            />
            Default snap to grid
          </label>

          <div className="flex flex-wrap items-center gap-3">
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
              className="w-32"
              aria-label="Snap sensitivity"
            />
            <span className="text-small font-mono" style={{ color: 'var(--color-text-muted)' }}>
              {settings.canvas.snapSensitivity.toFixed(1)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              Grid size
            </label>
            <input
              type="number"
              min={1}
              max={200}
              value={settings.canvas.gridSize}
              onChange={(e) => updateCanvasSettings({ gridSize: Number(e.target.value) })}
              className="input-base px-3 py-2 text-small w-28"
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

      <section className="panel-chrome p-4 mb-4">
        <h3 className="text-panel-title mb-3">Repository</h3>
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Sort patterns by
          </label>
          <select
            className={selectStyle()}
            value={settings.repositorySort}
            onChange={(e) => updateSettings({ repositorySort: e.target.value as RepositorySort })}
            aria-label="Repository sort order"
          >
            <option value="updated">Last updated</option>
            <option value="name">Name</option>
          </select>
        </div>
      </section>

      <section className="panel-chrome p-4 mb-4">
        <h3 className="text-panel-title mb-3">Workspace</h3>
        <p className="text-small mb-3" style={{ color: 'var(--color-text-muted)' }}>
          Optional folder for storing project files on desktop. This makes it easy to sync/backup using OneDrive/Dropbox/Git.
        </p>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              Folder
            </span>
            <span className="text-small font-mono truncate" title={settings.workspaceDir ?? ''} style={{ color: 'var(--color-text)' }}>
              {settings.workspaceDir ?? 'Not set'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-secondary px-3 py-2 text-small"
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
              className="btn-secondary px-3 py-2 text-small"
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

      <section className="panel-chrome p-4 mb-4">
        <h3 className="text-panel-title mb-3">Templates</h3>
        <div className="flex flex-col gap-3">
          <p className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Add one or more template locations. Web paths should point to a folder containing a <code>manifest.json</code>.
            Desktop folders can be added using <code>file:</code> (e.g. <code>file:C:\\PatternSoft\\templates</code>).
          </p>

          <div className="flex flex-col gap-2">
            {settings.templateLocations.map((loc, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={loc}
                  onChange={(e) => {
                    const next = [...settings.templateLocations]
                    next[idx] = e.target.value
                    updateSettings({ templateLocations: next })
                  }}
                  className="input-base flex-1 px-3 py-2 text-small"
                  placeholder={idx === 0 ? 'templates' : 'https://example.com/templates'}
                  aria-label={`Template location ${idx + 1}`}
                />
                <button
                  type="button"
                  className="btn-secondary px-3 py-2 text-small"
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
              className="btn-secondary px-3 py-2 text-small"
              onClick={() => updateSettings({ templateLocations: [...settings.templateLocations, ''] })}
            >
              Add location
            </button>
          </div>
        </div>
      </section>

      <section className="panel-chrome p-4 mb-4">
        <h3 className="text-panel-title mb-3">Export</h3>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              Paper size
            </label>
            <select
              className={selectStyle()}
              value={settings.export.paperSize}
              onChange={(e) => updateExportSettings({ paperSize: e.target.value as PaperSize })}
              aria-label="Paper size"
            >
              <option value="A4">A4</option>
              <option value="Letter">Letter</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="text-small" style={{ color: 'var(--color-text-muted)' }}>
              Scale
            </label>
            <input
              type="number"
              min={10}
              max={500}
              value={settings.export.scalePercent}
              onChange={(e) => updateExportSettings({ scalePercent: Number(e.target.value) })}
              className="input-base px-3 py-2 text-small w-28"
              aria-label="Scale percent"
            />
            <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>%</span>
          </div>
        </div>
      </section>

      <section className="panel-chrome p-4 mb-8">
        <h3 className="text-panel-title mb-3">Units</h3>
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-small" style={{ color: 'var(--color-text-muted)' }}>
            Preferred units
          </label>
          <select
            className={selectStyle()}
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
    </div>
  )
}

