import { useState, useEffect } from 'react'

export default function HealthScoreCard({ carrierId }) {
  const [health, setHealth] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadHealth()
  }, [carrierId])

  async function loadHealth() {
    setLoading(true)
    const data = await getCarrierHealthStatus(carrierId)
    setHealth(data)
    setLoading(false)
  }

  if (loading || !health) {
    return (
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
    )
  }

  const score = health.healthScore
  const getScoreColor = (score) => {
    if (score >= 70) return 'bg-red-100 text-red-700'
    if (score >= 50) return 'bg-orange-100 text-orange-700'
    if (score >= 30) return 'bg-yellow-100 text-yellow-700'
    return 'bg-green-100 text-green-700'
  }

  const getScoreSeverity = (score) => {
    if (score >= 70) return 'Critical'
    if (score >= 50) return 'High'
    if (score >= 30) return 'Medium'
    return 'Low'
  }

  return (
    <div className={`p-6 rounded-lg shadow ${getScoreColor(score)}`}>
      <h3 className="text-lg font-semibold mb-4">Carrier Health Score</h3>
      
      <div className="flex items-center justify-between mb-6">
        <div className="text-5xl font-bold">{score}</div>
        <div className="text-xl font-semibold">{getScoreSeverity(score)}</div>
      </div>

      {/* Score Bar */}
      <div className="w-full bg-gray-300 rounded-full h-3 mb-4">
        <div
          className={`h-3 rounded-full transition-all ${
            score >= 70 ? 'bg-red-600' :
            score >= 50 ? 'bg-orange-600' :
            score >= 30 ? 'bg-yellow-600' :
            'bg-green-600'
          }`}
          style={{ width: `${score}%` }}
        ></div>
      </div>

      <div className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <p className="font-semibold">Authority</p>
          <p>{health.carrier.allow_to_operate === 'Y' ? '✅ Active' : '❌ Lost'}</p>
        </div>
        <div>
          <p className="font-semibold">Out of Service</p>
          <p>{health.carrier.out_of_service ? '❌ Yes' : '✅ No'}</p>
        </div>
        <div>
          <p className="font-semibold">Complaints</p>
          <p>{health.carrier.complaint_count}</p>
        </div>
        <div>
          <p className="font-semibold">Violations</p>
          <p>{health.carrier.total_violations}</p>
        </div>
      </div>
    </div>
  )
}
