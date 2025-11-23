import { useState, useEffect } from 'react'
import { detectAnomalies } from '../lib/supabase'
import { AlertCircle, TrendingUp, AlertTriangle } from 'lucide-react'

export default function AnomalyDetector({ carrierId }) {
  const [anomalies, setAnomalies] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadAnomalies()
  }, [carrierId])

  async function loadAnomalies() {
    setLoading(true)
    const data = await detectAnomalies(carrierId)
    setAnomalies(data)
    setLoading(false)
  }

  const anomalyIcons = {
    'rapid_complaint_increase': <TrendingUp className="w-5 h-5" />,
    'high_safety_percentile': <AlertTriangle className="w-5 h-5" />,
    'high_violations': <AlertCircle className="w-5 h-5" />
  }

  if (loading) {
    return (
      <div className="flex justify-center py-4">
        <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-500"></div>
      </div>
    )
  }

  if (anomalies.length === 0) {
    return (
      <div className="text-center py-6 text-green-600">
        ✅ No anomalies detected
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {anomalies.map((anomaly, idx) => (
        <div
          key={idx}
          className={`p-4 rounded-lg border-l-4 ${
            anomaly.severity === 'high'
              ? 'bg-orange-50 border-orange-500 text-orange-900'
              : 'bg-yellow-50 border-yellow-500 text-yellow-900'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="flex-shrink-0 mt-0.5">
              {anomalyIcons[anomaly.type]}
            </div>
            <div>
              <h4 className="font-semibold">{anomaly.type.replace(/_/g, ' ').toUpperCase()}</h4>
              <p className="text-sm mt-1">{anomaly.description}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
