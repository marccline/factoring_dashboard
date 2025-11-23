import { useState, useEffect } from 'react'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { getMetricTrend } from '../lib/supabase'

export default function TrendChart({ carrierId, metricName = 'complaint_count', days = 30 }) {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(true)

  const metricLabels = {
    'complaint_count': 'Complaint Count',
    'total_violations': 'Total Violations',
    'basic_percentile': 'BASIC Percentile',
    'risk_score': 'Risk Score'
  }

  useEffect(() => {
    loadTrendData()
  }, [carrierId, metricName, days])

  async function loadTrendData() {
    setLoading(true)
    const trend = await getMetricTrend(carrierId, metricName, days)
    setData(trend)
    setLoading(false)
  }

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
      </div>
    )
  }

  if (data.length === 0) {
    return (
      <div className="text-center py-8 text-gray-500">
        No trend data available yet. Run monitoring to generate data.
      </div>
    )
  }

  return (
    <div className="bg-white p-6 rounded-lg shadow">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">
        {metricLabels[metricName] || metricName} - Last {days} Days
      </h3>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={data} margin={{ top: 5, right: 30, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" />
          <YAxis />
          <Tooltip />
          <Legend />
          <Line
            type="monotone"
            dataKey="value"
            stroke="#3b82f6"
            name={metricLabels[metricName]}
            dot={{ r: 4 }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
