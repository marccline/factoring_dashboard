import { useState, useEffect } from 'react'
import { getRecentMonitoringChanges, monitorAllCarriers, getMonitoringStats } from '../lib/supabase'
import { format } from 'date-fns'

export default function MonitoringDashboard() {
  const [recentChanges, setRecentChanges] = useState([])
  const [loading, setLoading] = useState(true)
  const [monitoring, setMonitoring] = useState(false)

  useEffect(() => {
    loadRecentChanges()
  }, [])

  async function loadRecentChanges() {
    setLoading(true)
    const data = await getRecentMonitoringChanges(30)
    setRecentChanges(data)
    setLoading(false)
  }

  async function runMonitoring() {
    setMonitoring(true)
    console.log('Running monitoring cycle...')
    const results = await monitorAllCarriers()
    console.log('Monitoring results:', results)
    
    // Refresh the changes list
    await loadRecentChanges()
    setMonitoring(false)
  }

  function getMetricIcon(metric) {
    const icons = {
      'complaint_count': '📞',
      'total_violations': '⚠️',
      'basic_percentile': '📊',
      'allow_to_operate': '🚚',
      'out_of_service': '🛑'
    }
    return icons[metric] || '📝'
  }

  function getSeverityColor(metric) {
    switch (metric) {
      case 'allow_to_operate':
      case 'out_of_service':
        return 'bg-red-50 border-l-4 border-red-500'
      case 'basic_percentile':
        return 'bg-orange-50 border-l-4 border-orange-500'
      default:
        return 'bg-blue-50 border-l-4 border-blue-500'
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Control Section */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-bold text-gray-900 mb-4">Monitoring Control</h2>
        
        <button
          onClick={runMonitoring}
          disabled={monitoring}
          className={`px-6 py-2 rounded-lg font-medium text-white transition-all ${
            monitoring
              ? 'bg-gray-400 cursor-not-allowed'
              : 'bg-blue-600 hover:bg-blue-700 active:scale-95'
          }`}
        >
          {monitoring ? '⏳ Monitoring all carriers...' : '▶️ Run Monitoring Cycle'}
        </button>
        <p className="mt-2 text-sm text-gray-600">
          This will simulate a FMCSA monitoring check for all carriers and record changes.
        </p>
      </div>

      {/* Recent Activity */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
          <h3 className="text-lg font-medium text-gray-900">Recent Monitoring Activity</h3>
          <button
            onClick={loadRecentChanges}
            className="px-3 py-1 text-sm bg-blue-100 text-blue-700 rounded hover:bg-blue-200"
          >
            🔄 Refresh
          </button>
        </div>

        {recentChanges.length === 0 ? (
          <div className="px-6 py-8 text-center text-gray-500">
            <p>No monitoring activity yet. Click "Run Monitoring Cycle" to start.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {recentChanges.map(change => (
              <div key={change.id} className={`px-6 py-4 ${getSeverityColor(change.metric_name)}`}>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{getMetricIcon(change.metric_name)}</span>
                      <div>
                        <p className="font-semibold text-gray-900">
                          {change.carriers?.company_name || 'Unknown'}
                          <span className="text-gray-600 text-sm ml-2">
                            ({change.carriers?.mc_number})
                          </span>
                        </p>
                        <p className="text-sm text-gray-700 mt-1">
                          <strong>{change.metric_name.replace(/_/g, ' ')}</strong>: 
                          {' '}<span className="text-gray-600">{change.old_value}</span>
                          {' '}→{' '}
                          <span className="font-medium text-gray-900">{change.new_value}</span>
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    {change.alert_triggered && (
                      <span className="inline-block px-2 py-1 bg-red-100 text-red-700 text-xs font-medium rounded-full">
                        🚨 Alert
                      </span>
                    )}
                    <p className="text-xs text-gray-500 mt-2">
                      {format(new Date(change.created_at), 'MMM dd, HH:mm')}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Statistics */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Monitoring Statistics</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-blue-50 p-4 rounded-lg">
            <p className="text-2xl font-bold text-blue-600">{recentChanges.length}</p>
            <p className="text-sm text-gray-600">Recent Changes</p>
          </div>
          <div className="bg-red-50 p-4 rounded-lg">
            <p className="text-2xl font-bold text-red-600">{recentChanges.filter(c => c.alert_triggered).length}</p>
            <p className="text-sm text-gray-600">Changes with Alerts</p>
          </div>
          <div className="bg-green-50 p-4 rounded-lg">
            <p className="text-2xl font-bold text-green-600">
              {Math.round((recentChanges.filter(c => !c.alert_triggered).length / recentChanges.length) * 100 || 0)}%
            </p>
            <p className="text-sm text-gray-600">Non-Alert Changes</p>
          </div>
          <div className="bg-purple-50 p-4 rounded-lg">
            <p className="text-2xl font-bold text-purple-600">
              {new Set(recentChanges.map(c => c.carrier_id)).size}
            </p>
            <p className="text-sm text-gray-600">Carriers Affected</p>
          </div>
        </div>
      </div>
    </div>
  )
}
