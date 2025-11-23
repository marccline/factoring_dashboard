import { useState, useEffect } from 'react'
import { 
  getActiveRiskSettings,
  saveRiskSettings,
  updateRiskSettings,
  getRiskSettingsPresets,
  getRiskSettingsAuditLog
} from '../lib/supabase'
import { AlertCircle, CheckCircle, RotateCcw } from 'lucide-react'

export default function RiskSettingsPanel({ factoring_company_id }) {
  const [tab, setTab] = useState('boundaries')
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState(null)
  const [presets, setPresets] = useState([])

  useEffect(() => {
    loadSettings()
    loadPresets()
  }, [factoring_company_id])

  async function loadSettings() {
    const activeSettings = await getActiveRiskSettings(factoring_company_id)
    setSettings(activeSettings)
    setLoading(false)
  }

  async function loadPresets() {
    const presets = await getRiskSettingsPresets(factoring_company_id)
    setPresets(presets)
  }

  async function handleSaveSettings() {
    setSaving(true)
    try {
      await updateRiskSettings(settings.id, settings)
      setMessage({ type: 'success', text: 'Settings saved successfully!' })
      setTimeout(() => setMessage(null), 3000)
    } catch (error) {
      setMessage({ type: 'error', text: `Error: ${error.message}` })
    } finally {
      setSaving(false)
    }
  }

  function handleChange(field, value) {
    // Validate numeric inputs
    const numValue = isNaN(value) ? value : Math.max(0, Math.min(100, parseInt(value)))
    setSettings({ ...settings, [field]: numValue })
  }

  if (loading) {
    return <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
  }

  return (
    <div className="space-y-6">
      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="flex gap-8" aria-label="Tabs">
          {[
            { id: 'boundaries', label: 'Risk Boundaries' },
            { id: 'weights', label: 'Component Weights' },
            { id: 'alerts', label: 'Alert Thresholds' },
            { id: 'history', label: 'History' }
          ].map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`py-2 px-1 border-b-2 font-medium text-sm ${
                tab === t.id
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Messages */}
      {message && (
        <div className={`p-4 rounded-lg flex gap-3 ${
          message.type === 'success'
            ? 'bg-green-50 border border-green-200'
            : 'bg-red-50 border border-red-200'
        }`}>
          {message.type === 'success' ? (
            <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
          )}
          <p className={message.type === 'success' ? 'text-green-800' : 'text-red-800'}>
            {message.text}
          </p>
        </div>
      )}

      {/* Tab Content */}
      {tab === 'boundaries' && (
        <RiskBoundariesTab settings={settings} onChange={handleChange} />
      )}
      {tab === 'weights' && (
        <ComponentWeightsTab settings={settings} onChange={handleChange} />
      )}
      {tab === 'alerts' && (
        <AlertThresholdsTab settings={settings} onChange={handleChange} />
      )}
      {tab === 'history' && (
        <HistoryTab factoring_company_id={factoring_company_id} />
      )}

      {/* Save Button */}
      <div className="flex justify-end gap-3 pt-4 border-t">
        <button
          onClick={() => loadSettings()}
          className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
        >
          <RotateCcw className="w-4 h-4 inline mr-2" />
          Reset
        </button>
        <button
          onClick={handleSaveSettings}
          disabled={saving}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
    </div>
  )
}

/**
 * Risk Boundaries Tab
 */
function RiskBoundariesTab({ settings, onChange }) {
  return (
    <div className="space-y-6">
      <div className="bg-blue-50 border border-blue-200 rounded p-4">
        <p className="text-sm text-blue-900">
          <strong>Note:</strong> Risk score ranges from 0-100, where higher = riskier.
          Adjust the thresholds below to categorize carriers differently.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-6">
        {/* Critical Threshold */}
        <div>
          <label className="block text-sm font-medium text-gray-900 mb-2">
            Critical Threshold (currently ≥ {settings.critical_threshold})
          </label>
          <input
            type="number"
            min="0"
            max="100"
            value={settings.critical_threshold}
            onChange={(e) => onChange('critical_threshold', e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
          <p className="text-xs text-gray-600 mt-1">
            Carriers with score ≥ {settings.critical_threshold} are "Critical"
          </p>
        </div>

        {/* High Threshold */}
        <div>
          <label className="block text-sm font-medium text-gray-900 mb-2">
            High Threshold (currently ≥ {settings.high_threshold})
          </label>
          <input
            type="number"
            min="0"
            max="100"
            value={settings.high_threshold}
            onChange={(e) => onChange('high_threshold', e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
          <p className="text-xs text-gray-600 mt-1">
            Carriers with score ≥ {settings.high_threshold} are "High Risk"
          </p>
        </div>

        {/* Medium Threshold */}
        <div>
          <label className="block text-sm font-medium text-gray-900 mb-2">
            Medium Threshold (currently ≥ {settings.medium_threshold})
          </label>
          <input
            type="number"
            min="0"
            max="100"
            value={settings.medium_threshold}
            onChange={(e) => onChange('medium_threshold', e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
          <p className="text-xs text-gray-600 mt-1">
            Carriers with score ≥ {settings.medium_threshold} are "Medium Risk"
          </p>
        </div>

        {/* Low Threshold */}
        <div>
          <label className="block text-sm font-medium text-gray-900 mb-2">
            Low Threshold (≥ 0, no adjustment needed)
          </label>
          <input
            type="number"
            disabled
            value="0"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-100"
          />
          <p className="text-xs text-gray-600 mt-1">
            Carriers below "Medium" are "Low Risk"
          </p>
        </div>
      </div>

      {/* Preview */}
      <RiskCategoryPreview settings={settings} />
    </div>
  )
}

/**
 * Component Weights Tab
 */
function ComponentWeightsTab({ settings, onChange }) {
  const totalWeight = 
    settings.authority_weight + 
    settings.out_of_service_weight + 
    settings.basic_percentile_weight + 
    settings.complaint_count_weight

  const isValid = totalWeight === 100

  return (
    <div className="space-y-6">
      <div className="bg-blue-50 border border-blue-200 rounded p-4">
        <p className="text-sm text-blue-900">
          <strong>How it works:</strong> Each component contributes points to the risk score.
          Adjust weights to emphasize factors that matter most to your business.
          Total must equal 100.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-6">
        {/* Authority Weight */}
        <WeightInput
          label="Lost Authority Weight"
          value={settings.authority_weight}
          onChange={(val) => onChange('authority_weight', val)}
          description="Points if carrier loses operating authority"
        />

        {/* Out of Service Weight */}
        <WeightInput
          label="Out of Service Weight"
          value={settings.out_of_service_weight}
          onChange={(val) => onChange('out_of_service_weight', val)}
          description="Points if carrier is placed out of service"
        />

        {/* BASIC Percentile Weight */}
        <WeightInput
          label="Safety Percentile Weight"
          value={settings.basic_percentile_weight}
          onChange={(val) => onChange('basic_percentile_weight', val)}
          description="Points based on FMCSA safety percentile"
        />

        {/* Complaint Count Weight */}
        <WeightInput
          label="Complaint Count Weight"
          value={settings.complaint_count_weight}
          onChange={(val) => onChange('complaint_count_weight', val)}
          description="Points based on number of complaints"
        />
      </div>

      {/* Total Weight Validation */}
      <div className={`p-4 rounded-lg flex gap-3 ${
        isValid
          ? 'bg-green-50 border border-green-200'
          : 'bg-red-50 border border-red-200'
      }`}>
        {isValid ? (
          <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0" />
        ) : (
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
        )}
        <div>
          <p className={isValid ? 'text-green-900 font-medium' : 'text-red-900 font-medium'}>
            Total Weight: {totalWeight}/100
          </p>
          {!isValid && (
            <p className="text-sm text-red-700 mt-1">
              Weights must total exactly 100. Currently {totalWeight > 100 ? 'over' : 'under'} by {Math.abs(100 - totalWeight)}.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

function WeightInput({ label, value, onChange, description }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-900 mb-2">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          type="number"
          min="0"
          max="100"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-16 px-3 py-2 border border-gray-300 rounded-lg text-center"
        />
        <span className="text-gray-600">points</span>
      </div>
      <p className="text-xs text-gray-600 mt-1">{description}</p>
    </div>
  )
}

/**
 * Alert Thresholds Tab
 */
function AlertThresholdsTab({ settings, onChange }) {
  return (
    <div className="space-y-6">
      <div className="bg-blue-50 border border-blue-200 rounded p-4">
        <p className="text-sm text-blue-900">
          <strong>Note:</strong> Adjust these thresholds to control when alerts are triggered.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-6">
        <div>
          <label className="block text-sm font-medium text-gray-900 mb-2">
            Complaint Spike Alert
          </label>
          <div className="flex items-center gap-2">
            <span>Alert if complaints increase by</span>
            <input
              type="number"
              value={settings.complaint_spike_threshold}
              onChange={(e) => onChange('complaint_spike_threshold', e.target.value)}
              className="w-16 px-3 py-2 border border-gray-300 rounded-lg text-center"
            />
            <span>or more</span>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-900 mb-2">
            High Violations Alert
          </label>
          <div className="flex items-center gap-2">
            <span>Alert if total violations exceed</span>
            <input
              type="number"
              value={settings.high_violations_threshold}
              onChange={(e) => onChange('high_violations_threshold', e.target.value)}
              className="w-16 px-3 py-2 border border-gray-300 rounded-lg text-center"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-900 mb-2">
            Safety Percentile High Alert
          </label>
          <div className="flex items-center gap-2">
            <span>Alert if BASIC percentile reaches</span>
            <input
              type="number"
              value={settings.safety_percentile_high}
              onChange={(e) => onChange('safety_percentile_high', e.target.value)}
              className="w-16 px-3 py-2 border border-gray-300 rounded-lg text-center"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-900 mb-2">
            Safety Percentile Critical Alert
          </label>
          <div className="flex items-center gap-2">
            <span>Critical alert if percentile reaches</span>
            <input
              type="number"
              value={settings.safety_percentile_critical}
              onChange={(e) => onChange('safety_percentile_critical', e.target.value)}
              className="w-16 px-3 py-2 border border-gray-300 rounded-lg text-center"
            />
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * History Tab
 */
function HistoryTab({ factoring_company_id }) {
  const [auditLog, setAuditLog] = useState([])
  const [historyLoading, setHistoryLoading] = useState(true)

  useEffect(() => {
    loadAuditLog()
  }, [factoring_company_id])

  async function loadAuditLog() {
    const log = await getRiskSettingsAuditLog(factoring_company_id)
    setAuditLog(log)
    setHistoryLoading(false)
  }

  if (historyLoading) {
    return <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
  }

  return (
    <div className="space-y-4">
      {auditLog.length === 0 ? (
        <p className="text-gray-600">No setting changes yet</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-4 py-2 text-left">Date</th>
                <th className="px-4 py-2 text-left">Setting Changed</th>
                <th className="px-4 py-2 text-left">Old Value</th>
                <th className="px-4 py-2 text-left">New Value</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {auditLog.map(entry => (
                <tr key={entry.id} className="hover:bg-gray-50">
                  <td className="px-4 py-2 text-gray-600">
                    {new Date(entry.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-2 font-medium text-gray-900">
                    {entry.field_changed.replace(/_/g, ' ')}
                  </td>
                  <td className="px-4 py-2 text-gray-600">{entry.old_value}</td>
                  <td className="px-4 py-2 font-medium text-blue-600">{entry.new_value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/**
 * Preview how categories change with new thresholds
 */
function RiskCategoryPreview({ settings }) {
  const sampleCarriers = [
    { name: 'ABC Trucking', score: 15 },
    { name: 'Quick Freight', score: 35 },
    { name: 'FastLine Inc', score: 58 },
    { name: 'Risky Transport', score: 75 }
  ]

  function getCategoryWithSettings(score) {
    if (score >= settings.critical_threshold) return 'Critical'
    if (score >= settings.high_threshold) return 'High'
    if (score >= settings.medium_threshold) return 'Medium'
    return 'Low'
  }

  return (
    <div className="mt-6 p-4 bg-gray-50 rounded-lg">
      <p className="font-medium text-gray-900 mb-3">Preview (Sample Carriers):</p>
      <div className="space-y-2 text-sm">
        {sampleCarriers.map(carrier => (
          <div key={carrier.name} className="flex items-center justify-between">
            <span className="text-gray-700">{carrier.name} (Score: {carrier.score})</span>
            <span className={`px-2 py-1 rounded text-xs font-semibold ${
              getCategoryWithSettings(carrier.score) === 'Critical' ? 'bg-red-100 text-red-800' :
              getCategoryWithSettings(carrier.score) === 'High' ? 'bg-orange-100 text-orange-800' :
              getCategoryWithSettings(carrier.score) === 'Medium' ? 'bg-yellow-100 text-yellow-800' :
              'bg-green-100 text-green-800'
            }`}>
              {getCategoryWithSettings(carrier.score)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
