import { useState, useEffect } from 'react'
import { getActiveAlerts, acknowledgeAlert, resolveAlert } from '../lib/supabase'
import { format } from 'date-fns'

export default function AlertPanel() {
  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all') // 'all', 'critical', 'unacknowledged'

  useEffect(() => {
    loadAlerts()
    // Refresh every 30 seconds
    const interval = setInterval(loadAlerts, 30000)
    return () => clearInterval(interval)
  }, [])

  async function loadAlerts() {
    setLoading(true)
    const data = await getActiveAlerts(50)
    setAlerts(data)
    setLoading(false)
  }

  async function handleAcknowledge(alertId, e) {
    e.stopPropagation()
    await acknowledgeAlert(alertId)
    await loadAlerts()
  }

  async function handleResolve(alertId, e) {
    e.stopPropagation()
    try {
      const note = prompt('Enter resolution note (optional):')
      if (note === null) return // User cancelled the prompt
      
      const success = await resolveAlert(alertId, note || '')
      if (success) {
        await loadAlerts()
      } else {
        console.error('Failed to resolve alert')
        alert('Failed to resolve alert. Check console for details.')
      }
    } catch (error) {
      console.error('Error resolving alert:', error)
      alert('Error resolving alert: ' + error.message)
    }
  }

  function getSeverityColor(severity) {
    switch (severity) {
      case 'critical':
        return 'bg-red-50 border-l-4 border-red-500 text-red-900'
      case 'high':
        return 'bg-orange-50 border-l-4 border-orange-500 text-orange-900'
      case 'medium':
        return 'bg-yellow-50 border-l-4 border-yellow-500 text-yellow-900'
      case 'low':
        return 'bg-blue-50 border-l-4 border-blue-500 text-blue-900'
      default:
        return 'bg-gray-50 border-l-4 border-gray-500'
    }
  }

  function getSeverityBadge(severity) {
    const badges = {
      'critical': { label: 'CRITICAL', bg: 'bg-red-600' },
      'high': { label: 'HIGH', bg: 'bg-orange-600' },
      'medium': { label: 'MEDIUM', bg: 'bg-yellow-600' },
      'low': { label: 'LOW', bg: 'bg-blue-600' }
    }
    const badge = badges[severity] || badges['low']
    return `${badge.bg} text-white text-xs font-bold px-2 py-1 rounded`
  }

  const filteredAlerts = alerts.filter(alert => {
    if (filter === 'critical') return alert.severity === 'critical'
    if (filter === 'unacknowledged') return !alert.acknowledged
    return true
  })

  if (loading) {
    return (
      <div className="flex items-center justify-center h-32">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Filter Tabs */}
      <div className="flex gap-2 mb-4">
        {[
          { key: 'all', label: 'All Alerts' },
          { key: 'critical', label: '🔴 Critical' },
          { key: 'unacknowledged', label: '👁️ Unacknowledged' }
        ].map(tab => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              filter === tab.key
                ? 'bg-blue-600 text-white'
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            {tab.label}
            <span className="ml-2">
              ({alerts.filter(a => 
                tab.key === 'all' ? true :
                tab.key === 'critical' ? a.severity === 'critical' :
                !a.acknowledged
              ).length})
            </span>
          </button>
        ))}
      </div>

      {/* Alerts List */}
      {filteredAlerts.length === 0 ? (
        <div className="bg-green-50 border-l-4 border-green-500 p-4 rounded-lg">
          <p className="text-green-700 font-medium">✅ No alerts</p>
          <p className="text-green-600 text-sm">All systems are running smoothly!</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredAlerts.map(alert => (
            <div
              key={alert.id}
              className={`p-4 rounded-lg ${getSeverityColor(alert.severity)}`}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <span className={getSeverityBadge(alert.severity)}>
                      {alert.severity.toUpperCase()}
                    </span>
                    {alert.acknowledged && (
                      <span className="bg-gray-600 text-white text-xs font-bold px-2 py-1 rounded">
                        ✓ ACKNOWLEDGED
                      </span>
                    )}
                  </div>

                  <h3 className="font-bold text-lg mb-1">{alert.title}</h3>
                  
                  <p className="text-sm opacity-90 mb-2">{alert.message}</p>
                  
                  <div className="grid grid-cols-2 gap-2 text-sm mb-2">
                    <div>
                      <span className="font-semibold">Carrier:</span>{' '}
                      {alert.carriers?.company_name} ({alert.carriers?.mc_number})
                    </div>
                    <div>
                      <span className="font-semibold">Metric:</span>{' '}
                      {alert.metric_name?.replace(/_/g, ' ')}
                    </div>
                    <div>
                      <span className="font-semibold">Detected:</span>{' '}
                      {alert.detected_value}
                    </div>
                    <div>
                      <span className="font-semibold">Time:</span>{' '}
                      {format(new Date(alert.created_at), 'MMM dd, HH:mm')}
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 mt-3 pt-3 border-t border-current border-opacity-20">
                {!alert.acknowledged && (
                  <button
                    onClick={(e) => handleAcknowledge(alert.id, e)}
                    className="px-3 py-1 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 transition-colors"
                  >
                    👁️ Acknowledge
                  </button>
                )}
                <button
                  onClick={(e) => handleResolve(alert.id, e)}
                  className="px-3 py-1 bg-green-600 text-white text-sm rounded hover:bg-green-700 transition-colors"
                >
                  ✓ Resolve
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Statistics */}
      <div className="bg-white p-4 rounded-lg shadow mt-6">
        <h4 className="font-semibold text-gray-900 mb-3">Alert Summary</h4>
        <div className="grid grid-cols-4 gap-2 text-sm">
          <div className="bg-red-50 p-2 rounded text-center">
            <p className="text-2xl font-bold text-red-600">
              {alerts.filter(a => a.severity === 'critical').length}
            </p>
            <p className="text-gray-600">Critical</p>
          </div>
          <div className="bg-orange-50 p-2 rounded text-center">
            <p className="text-2xl font-bold text-orange-600">
              {alerts.filter(a => a.severity === 'high').length}
            </p>
            <p className="text-gray-600">High</p>
          </div>
          <div className="bg-yellow-50 p-2 rounded text-center">
            <p className="text-2xl font-bold text-yellow-600">
              {alerts.filter(a => a.severity === 'medium').length}
            </p>
            <p className="text-gray-600">Medium</p>
          </div>
          <div className="bg-blue-50 p-2 rounded text-center">
            <p className="text-2xl font-bold text-blue-600">
              {alerts.filter(a => !a.acknowledged).length}
            </p>
            <p className="text-gray-600">Unacknowledged</p>
          </div>
        </div>
      </div>
    </div>
  )
}
