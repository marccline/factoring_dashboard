import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { format } from 'date-fns'

export default function AlertHistory({ carrierId = null }) {
  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(true)
  const [showResolved, setShowResolved] = useState(false)

  useEffect(() => {
    loadAlertHistory()
  }, [carrierId, showResolved])

  async function loadAlertHistory() {
    setLoading(true)
    
    let query = supabase
      .from('alerts')
      .select(`
        *,
        carriers:carrier_id (id, company_name, mc_number)
      `)

    if (carrierId) {
      query = query.eq('carrier_id', carrierId)
    }

    // If showResolved is true, show only resolved alerts
    // If showResolved is false, show only unresolved alerts
    if (showResolved) {
      query = query.eq('resolved', true)
    } else {
      query = query.eq('resolved', false)
    }

    const { data, error } = await query.order('created_at', { ascending: false }).limit(100)

    if (error) {
      console.error('Error fetching alert history:', error)
    } else {
      setAlerts(data || [])
    }

    setLoading(false)
  }

  function getSeverityColor(severity) {
    const colors = {
      'critical': 'text-red-600',
      'high': 'text-orange-600',
      'medium': 'text-yellow-600',
      'low': 'text-blue-600'
    }
    return colors[severity] || 'text-gray-600'
  }

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-lg shadow overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-200">
        <div className="flex justify-between items-center">
          <h3 className="text-lg font-medium text-gray-900">Alert History</h3>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={showResolved}
              onChange={(e) => setShowResolved(e.target.checked)}
              className="rounded"
            />
            <span className="text-sm text-gray-600">Show Resolved</span>
          </label>
        </div>
      </div>

      {alerts.length === 0 ? (
        <div className="px-6 py-8 text-center text-gray-500">
          No {showResolved ? 'resolved' : 'active'} alerts found.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-6 py-3 text-left font-medium text-gray-700">Time</th>
                <th className="px-6 py-3 text-left font-medium text-gray-700">Carrier</th>
                <th className="px-6 py-3 text-left font-medium text-gray-700">Alert</th>
                <th className="px-6 py-3 text-left font-medium text-gray-700">Severity</th>
                <th className="px-6 py-3 text-left font-medium text-gray-700">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {alerts.map(alert => (
                <tr key={alert.id} className="hover:bg-gray-50">
                  <td className="px-6 py-3 text-gray-600 whitespace-nowrap">
                    {format(new Date(alert.created_at), 'MMM dd HH:mm')}
                  </td>
                  <td className="px-6 py-3 text-gray-700">
                    {alert.carriers?.company_name} ({alert.carriers?.mc_number})
                  </td>
                  <td className="px-6 py-3">
                    <div>
                      <p className="font-medium">{alert.title}</p>
                      <p className="text-xs text-gray-500 mt-1">{alert.message}</p>
                    </div>
                  </td>
                  <td className={`px-6 py-3 font-medium ${getSeverityColor(alert.severity)}`}>
                    {alert.severity.toUpperCase()}
                  </td>
                  <td className="px-6 py-3">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                      alert.resolved
                        ? 'bg-green-100 text-green-800'
                        : alert.acknowledged
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-red-100 text-red-800'
                    }`}>
                      {alert.resolved ? '✓ Resolved' : alert.acknowledged ? '👁️ Acknowledged' : 'Open'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
