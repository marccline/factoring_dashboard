import { useState, useEffect } from 'react'
import { getPortfolioStats } from '../lib/supabase'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'

export default function AnalyticsDashboard() {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [lastRefresh, setLastRefresh] = useState(new Date())
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  useEffect(() => {
    loadStats()
  
    // Add auto-refresh every 30 seconds to catch monitoring updates
    // This ensures the Analytics Dashboard stays in sync with new monitoring data
    const interval = setInterval(() => {
      console.log('[AnalyticsDashboard] Auto-refreshing stats...')
      loadStats()
    }, 30000) // Refresh every 30 seconds
  
    return () => {
      if (interval) clearInterval(interval)
    }
  }, []) // Empty dependency array is correct here

  async function loadStats() {
    setLoading(true)
    try {
      const data = await getPortfolioStats()
      setStats(data)
      setLastRefresh(new Date())
      setRefreshTrigger(prev => prev + 1) // Force re-render
    } catch (error) {
      console.error('Error loading portfolio stats:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading || !stats) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
      </div>
    )
  }

  const riskData = [
    { name: 'Critical', count: stats?.criticalCarriers || 0, color: '#dc2626' },
    { name: 'High', count: stats?.highRiskCarriers || 0, color: '#ea580c' },
    { name: 'Medium', count: stats?.mediumRiskCarriers || 0, color: '#eab308' },
    { name: 'Low', count: stats?.lowRiskCarriers || 0, color: '#22c55e' }
  ]

  const formatLastRefresh = () => {
    const now = new Date()
    const diffSeconds = Math.floor((now - lastRefresh) / 1000)
    if (diffSeconds < 60) {
      return `${diffSeconds}s ago`
    }
    const diffMinutes = Math.floor(diffSeconds / 60)
    return `${diffMinutes}m ago`
  }

  return (
    <div className="space-y-6">
      {/* Last Refresh Info */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-700">
        <span className="font-medium">Auto-refreshing every 30 seconds</span>
        <span className="ml-2 text-blue-600">Last refresh: {formatLastRefresh()}</span>
        <button
          onClick={loadStats}
          className="ml-3 px-2 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 transition-colors"
        >
          Refresh Now
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-6 rounded-lg shadow">
          <p className="text-gray-600 text-sm">Total Carriers</p>
          <p className="text-3xl font-bold text-gray-900">{stats.totalCarriers}</p>
        </div>
        <div className="bg-blue-50 p-6 rounded-lg shadow">
          <p className="text-blue-600 text-sm">Average Health Score</p>
          <p className="text-3xl font-bold text-blue-900">{stats.averageHealth}</p>
        </div>
        <div className="bg-red-50 p-6 rounded-lg shadow">
          <p className="text-red-600 text-sm">Critical Carriers</p>
          <p className="text-3xl font-bold text-red-900">{stats.criticalCarriers}</p>
        </div>
        <div className="bg-orange-50 p-6 rounded-lg shadow">
          <p className="text-orange-600 text-sm">High Risk</p>
          <p className="text-3xl font-bold text-orange-900">{stats.highRiskCarriers}</p>
        </div>
      </div>

      {/* Risk Distribution Chart */}
      <div className="bg-white p-6 rounded-lg shadow">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Risk Distribution</h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart key={`risk-chart-${refreshTrigger}`} data={riskData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="count" fill="#3b82f6" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Risk Breakdown */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-red-50 p-4 rounded-lg">
          <p className="text-red-600 font-semibold">Critical</p>
          <p className="text-2xl font-bold text-red-900">{stats.criticalCarriers}</p>
          <p className="text-xs text-red-600 mt-1">
            {Math.round((stats.criticalCarriers / stats.totalCarriers) * 100)}% of portfolio
          </p>
        </div>
        <div className="bg-orange-50 p-4 rounded-lg">
          <p className="text-orange-600 font-semibold">High Risk</p>
          <p className="text-2xl font-bold text-orange-900">{stats.highRiskCarriers}</p>
          <p className="text-xs text-orange-600 mt-1">
            {Math.round((stats.highRiskCarriers / stats.totalCarriers) * 100)}% of portfolio
          </p>
        </div>
        <div className="bg-yellow-50 p-4 rounded-lg">
          <p className="text-yellow-600 font-semibold">Medium Risk</p>
          <p className="text-2xl font-bold text-yellow-900">{stats.mediumRiskCarriers}</p>
          <p className="text-xs text-yellow-600 mt-1">
            {Math.round((stats.mediumRiskCarriers / stats.totalCarriers) * 100)}% of portfolio
          </p>
        </div>
        <div className="bg-green-50 p-4 rounded-lg">
          <p className="text-green-600 font-semibold">Low Risk</p>
          <p className="text-2xl font-bold text-green-900">{stats.lowRiskCarriers}</p>
          <p className="text-xs text-green-600 mt-1">
            {Math.round((stats.lowRiskCarriers / stats.totalCarriers) * 100)}% of portfolio
          </p>
        </div>
      </div>
    </div>
  )
}