import { useEffect, useMemo, useRef, useState } from 'react'
import { DialogShell } from './DialogShell'
import { Button } from '../ui/Button'
import { isTauri, readProjectFile, type PatternRecord } from '../services/repository'
import {
  readSeamlyMeasurements,
  readSeamlyPatternInfo,
  type SeamlyMeasurements,
  type SeamlyPatternInfo,
} from '../services/seamly/patternImport'
import { resolveNextTo, seamlyDocument, SEAMLY_MEASUREMENT_EXTENSIONS, type SeamlyDocument } from '../services/seamly/openSeamly'
import { t } from '../i18n'

export interface SeamlyImportRequest {
  xml: string
  /** The file's name, or its full path in the desktop app. */
  fileName: string
  /** Full path in the desktop app, to find the measurement file next to it. */
  path: string | null
}

export interface SeamlyImportDialogProps {
  request: SeamlyImportRequest | null
  onClose: () => void
  onOpen: (record: PatternRecord, doc: SeamlyDocument) => void
  /** Id for the new document. */
  createId: () => string
}

const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p

/** "Open" on a Seamly2D / Valentina pattern: pick its measurements, see what comes across, open it. */
export function SeamlyImportDialog({ request, onClose, onOpen, createId }: SeamlyImportDialogProps) {
  const [measurements, setMeasurements] = useState<SeamlyMeasurements | null>(null)
  const [measName, setMeasName] = useState<string | null>(null)
  const [measError, setMeasError] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const info = useMemo<SeamlyPatternInfo | null>(() => {
    if (!request) return null
    try {
      return readSeamlyPatternInfo(request.xml)
    } catch {
      return null
    }
  }, [request])

  const applyMeasurements = (raw: string, name: string) => {
    try {
      setMeasurements(readSeamlyMeasurements(raw))
      setMeasName(name)
      setMeasError(false)
    } catch {
      setMeasError(true)
    }
  }

  // A new pattern: forget the last measurements; in the desktop app, look for its own file.
  useEffect(() => {
    setMeasurements(null)
    setMeasName(null)
    setMeasError(false)
    if (!request?.path || !info?.measurementsPath || !info.measurementNames.length || !isTauri()) return
    let live = true
    const near = resolveNextTo(request.path, info.measurementsPath)
    readProjectFile(near)
      .then((raw) => {
        if (!live) return
        setMeasurements(readSeamlyMeasurements(raw))
        setMeasName(baseName(near))
      })
      .catch(() => {
        // Not there (moved, or made on another computer): the person picks it.
      })
    return () => {
      live = false
    }
  }, [request, info])

  const preview = useMemo(() => {
    if (!request || !info) return null
    try {
      return seamlyDocument(request.xml, request.fileName, measurements, 'preview')
    } catch {
      return null
    }
  }, [request, info, measurements])

  const chooseMeasurements = async () => {
    if (!isTauri()) {
      inputRef.current?.click()
      return
    }
    try {
      const { open } = await import('@tauri-apps/plugin-dialog')
      const selected = await open({
        multiple: false,
        filters: [{ name: t('Measurement file'), extensions: [...SEAMLY_MEASUREMENT_EXTENSIONS] }],
      })
      const path = Array.isArray(selected) ? selected[0] : selected
      if (!path || typeof path !== 'string') return
      applyMeasurements(await readProjectFile(path), baseName(path))
    } catch {
      setMeasError(true)
    }
  }

  if (!request) return null
  const name = baseName(request.fileName)
  const needs = info?.measurementNames.length ?? 0
  const total = preview ? preview.result.pieces.length + preview.result.skippedPieces.length : 0
  const opened = preview?.result.pieces.length ?? 0

  const open = () => {
    if (!preview || !opened || !request) return
    const doc = seamlyDocument(request.xml, request.fileName, measurements, createId())
    onOpen(doc.record, doc)
  }

  return (
    <DialogShell open={!!request} onClose={onClose} titleId="seamly-import-title" maxWidth="max-w-lg">
      <h3 id="seamly-import-title" className="text-panel-title mb-2">
        {t('Open Seamly2D or Valentina pattern')}
      </h3>
      {!info ? (
        <p className="text-small mb-3" style={{ color: 'var(--color-error)' }}>
          {t('This file could not be read as a Seamly2D or Valentina pattern.')}
        </p>
      ) : (
        <>
          {needs > 0 ? (
            <p className="text-small mb-3">
              {info.measurementsPath
                ? t('{0} is drafted from body measurements. Choose the measurement file it was made with ({1}).', name, baseName(info.measurementsPath))
                : t('{0} is drafted from body measurements. Choose the measurement file it was made with.', name)}
            </p>
          ) : (
            <p className="text-small mb-3">{t('{0} uses no body measurements.', name)}</p>
          )}
          {needs > 0 && (
            <div className="flex items-center gap-2 mb-3">
              <Button onClick={() => void chooseMeasurements()}>{t('Choose measurement file…')}</Button>
              <span className="text-small" style={{ color: 'var(--color-text-muted)' }}>
                {measName ?? t('No measurement file chosen')}
              </span>
            </div>
          )}
          {measError && (
            <p className="text-small mb-3" style={{ color: 'var(--color-error)' }}>
              {t('Could not read the measurement file.')}
            </p>
          )}
          {measurements?.multisize && (
            <p className="text-small mb-3" style={{ color: 'var(--color-text-muted)' }}>
              {t('This is a multisize file: the pattern opens in its base size.')}
            </p>
          )}
          {preview && total === 0 && (
            <p className="text-small mb-3" style={{ color: 'var(--color-error)' }}>
              {t('This pattern has no pieces yet. Make its pieces in Seamly2D or Valentina first.')}
            </p>
          )}
          {preview && total > 0 && (
            <p className="text-small mb-1" role="status">
              {t('{0} of {1} pieces can be opened.', opened, total)}
            </p>
          )}
          {preview && preview.result.missingMeasurements.length > 0 && (
            <p className="text-small mb-1" style={{ color: 'var(--color-text-muted)' }}>
              {t('Missing measurements: {0}', preview.result.missingMeasurements.join(', '))}
            </p>
          )}
          {preview && preview.result.skippedPieces.length > 0 && (
            <p className="text-small mb-1" style={{ color: 'var(--color-text-muted)' }}>
              {t('Not opened: {0}', preview.result.skippedPieces.map((p) => p.name).join(', '))}
            </p>
          )}
          <p className="text-small mt-3 mb-3" style={{ color: 'var(--color-text-muted)' }}>
            {t('The pieces come in as fixed shapes for these measurements, with their curves, seam allowance and cut count. Formulas, notches and labels stay behind.')}
          </p>
        </>
      )}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>{t('Cancel')}</Button>
        <Button variant="primary" onClick={open} disabled={!opened}>
          {t('Open pattern')}
        </Button>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={SEAMLY_MEASUREMENT_EXTENSIONS.map((e) => `.${e}`).join(',')}
        className="sr-only"
        aria-label={t('Choose measurement file…')}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (!file) return
          void file.text().then((raw) => applyMeasurements(raw, file.name))
          e.target.value = ''
        }}
      />
    </DialogShell>
  )
}

