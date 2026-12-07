import { useEffect, useMemo, useState } from 'react'
import { Check, LoaderCircle, SlidersHorizontal } from 'lucide-react'
import { m } from 'motion/react'
import { MAX_INTEGER, settingsPayload, validateSettings } from '../domain.js'
import { rise } from '../motion.js'
import PageHeader from '../components/PageHeader.jsx'

function toFormValues(settings) {
  return {
    workspaceName: settings.workspaceName,
    currencyLabel: settings.currencyLabel,
    defaultMinStock: String(settings.defaultMinStock),
    lowStockAlertsEnabled: settings.lowStockAlertsEnabled,
  }
}

export default function SettingsPage({
  api,
  settings,
  loading,
  loaded,
  loadError,
  onRetry,
  onNotice,
  onSettingsSaved,
}) {
  const savedValues = useMemo(() => toFormValues(settings), [settings])
  const [values, setValues] = useState(savedValues)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [errors, setErrors] = useState({})

  useEffect(() => {
    setValues(savedValues)
  }, [savedValues])

  const dirty =
    loaded &&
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
      onSettingsSaved?.(persisted)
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

        {loading && !loaded ? (
          <div className="loading-state" role="status">
            <h3>Loading workspace settings</h3>
            <p>Fetching persisted configuration from your API.</p>
          </div>
        ) : loadError && !loaded ? (
          <div className="empty-state">
            <h3>Could not load settings</h3>
            <p>{loadError}</p>
            <button
              type="button"
              className="button secondary"
              onClick={onRetry}
              disabled={loading}
            >
              Retry
            </button>
          </div>
        ) : (
          loaded && (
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
