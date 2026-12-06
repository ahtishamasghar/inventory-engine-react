import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, LoaderCircle, SlidersHorizontal } from 'lucide-react'
import { m } from 'motion/react'
import { MAX_INTEGER, settingsPayload, validateSettings } from '../domain.js'
import { rise } from '../motion.js'
import PageHeader from '../components/PageHeader.jsx'

export default function SettingsPage({ api, onNotice }) {
  const [values, setValues] = useState(null)
  const [savedValues, setSavedValues] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [errors, setErrors] = useState({})
  const requestRef = useRef(null)

  const loadSettings = useCallback(async () => {
    requestRef.current?.abort()
    const controller = new AbortController()
    requestRef.current = controller
    setLoading(true)
    setLoadError('')
    try {
      const data = await api.settings.get(controller.signal)
      if (!controller.signal.aborted) {
        const normalized = {
          workspaceName: data.workspaceName,
          currencyLabel: data.currencyLabel,
          defaultMinStock: String(data.defaultMinStock),
          lowStockAlertsEnabled: data.lowStockAlertsEnabled,
        }
        setValues(normalized)
        setSavedValues(normalized)
      }
    } catch (err) {
      if (!controller.signal.aborted) setLoadError(err.message)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [api])

  useEffect(() => {
    loadSettings()
    return () => requestRef.current?.abort()
  }, [loadSettings])

  const dirty =
    values &&
    savedValues &&
    (values.workspaceName !== savedValues.workspaceName ||
      values.currencyLabel !== savedValues.currencyLabel ||
      values.defaultMinStock !== savedValues.defaultMinStock ||
      values.lowStockAlertsEnabled !== savedValues.lowStockAlertsEnabled)

  async function submit(event) {
    event.preventDefault()
    const validation = validateSettings(values)
    setErrors(validation)
    if (Object.keys(validation).length) return

    setSaving(true)
    setSaveError('')
    try {
      const persisted = await api.settings.update(settingsPayload(values))
      const normalized = {
        workspaceName: persisted.workspaceName,
        currencyLabel: persisted.currencyLabel,
        defaultMinStock: String(persisted.defaultMinStock),
        lowStockAlertsEnabled: persisted.lowStockAlertsEnabled,
      }
      setValues(normalized)
      setSavedValues(normalized)
      onNotice({ message: 'Workspace settings saved.' })
    } catch (err) {
      setSaveError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader title="Settings" error={loadError} />
      <m.section
        variants={rise}
        className="inventory-card glass department-card"
        aria-labelledby="settings-heading"
      >
        <div className="inventory-heading">
          <div className="inventory-title">
            <span className="section-icon">
              <SlidersHorizontal size={19} />
            </span>
            <div>
              <h2 id="settings-heading">Workspace Configuration</h2>
              <p className="showing-summary">
                Persisted in SQLite application_metadata
              </p>
            </div>
          </div>
        </div>

        {loading && !values ? (
          <div className="loading-state" role="status">
            <h3>Loading workspace settings</h3>
            <p>Fetching persisted configuration from your API.</p>
          </div>
        ) : loadError && !values ? (
          <div className="empty-state">
            <h3>Could not load settings</h3>
            <p>{loadError}</p>
            <button
              type="button"
              className="button secondary"
              onClick={loadSettings}
            >
              Retry
            </button>
          </div>
        ) : (
          values && (
            <form className="settings-form" onSubmit={submit} noValidate>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="settings-workspaceName">Workspace Name</label>
                  <input
                    id="settings-workspaceName"
                    type="text"
                    required
                    maxLength={80}
                    value={values.workspaceName}
                    disabled={saving}
                    aria-invalid={Boolean(errors.workspaceName)}
                    onChange={(event) => {
                      setValues((c) => ({
                        ...c,
                        workspaceName: event.target.value,
                      }))
                      setErrors((c) => ({ ...c, workspaceName: '' }))
                    }}
                  />
                  {errors.workspaceName && (
                    <span className="field-error" role="alert">
                      {errors.workspaceName}
                    </span>
                  )}
                </div>

                <div className="field">
                  <label htmlFor="settings-currencyLabel">
                    Currency Label (optional)
                  </label>
                  <input
                    id="settings-currencyLabel"
                    type="text"
                    maxLength={12}
                    placeholder="e.g. USD, PKR, $"
                    value={values.currencyLabel}
                    disabled={saving}
                    aria-invalid={Boolean(errors.currencyLabel)}
                    onChange={(event) => {
                      setValues((c) => ({
                        ...c,
                        currencyLabel: event.target.value,
                      }))
                      setErrors((c) => ({ ...c, currencyLabel: '' }))
                    }}
                  />
                  {errors.currencyLabel && (
                    <span className="field-error" role="alert">
                      {errors.currencyLabel}
                    </span>
                  )}
                </div>

                <div className="field">
                  <label htmlFor="settings-defaultMinStock">
                    Default Minimum Stock
                  </label>
                  <input
                    id="settings-defaultMinStock"
                    type="number"
                    min={0}
                    max={MAX_INTEGER}
                    value={values.defaultMinStock}
                    disabled={saving}
                    aria-invalid={Boolean(errors.defaultMinStock)}
                    onChange={(event) => {
                      setValues((c) => ({
                        ...c,
                        defaultMinStock: event.target.value,
                      }))
                      setErrors((c) => ({ ...c, defaultMinStock: '' }))
                    }}
                  />
                  {errors.defaultMinStock && (
                    <span className="field-error" role="alert">
                      {errors.defaultMinStock}
                    </span>
                  )}
                </div>

                <div className="field field-checkbox">
                  <label className="checkbox-row" htmlFor="settings-lowStockAlerts">
                    <input
                      id="settings-lowStockAlerts"
                      type="checkbox"
                      checked={values.lowStockAlertsEnabled}
                      disabled={saving}
                      onChange={(event) =>
                        setValues((c) => ({
                          ...c,
                          lowStockAlertsEnabled: event.target.checked,
                        }))
                      }
                    />
                    <span>Enable low-stock watch alerts</span>
                  </label>
                </div>
              </div>

              {saveError && (
                <p className="inline-error" role="alert">
                  {saveError}
                </p>
              )}

              <div className="dialog-footer">
                <button
                  type="submit"
                  className="button primary"
                  disabled={saving || !dirty}
                >
                  {saving && <LoaderCircle size={16} className="spin" />}
                  {saving ? 'Saving…' : 'Save Settings'}
                  {!saving && <Check size={15} />}
                </button>
              </div>
            </form>
          )
        )}
      </m.section>
    </>
  )
}
