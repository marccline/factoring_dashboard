import { useState } from 'react'
// import CarrierTable from './components/CarrierTable'
// import MonitoringDashboard from './components/MonitoringDashboard'
// import AlertPanel from './components/AlertPanel'
// import AlertHistory from './components/AlertHistory'
// import AnalyticsDashboard from './components/AnalyticsDashboard'
// import RiskSettingsPanel from './components/RiskSettingsPanel'
import UnderwritingDashboard from './components/UnderwritingDashboard'
import InvoiceManagement from './components/InvoiceManagement'

function App() {
  const [activeTab, setActiveTab] = useState('underwriting')

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-6">
          <h1 className="text-3xl font-bold text-gray-900">
            Carrier Risk Dashboard
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Monitor and manage carrier risk scores with real-time compliance tracking
          </p>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="bg-white shadow-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex gap-8 overflow-x-auto">
            {/* Underwriting Tab */}
            <button
              onClick={() => setActiveTab('underwriting')}
              className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors whitespace-nowrap ${
                activeTab === 'underwriting'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              📋 Underwriting
            </button>

            {/* Invoices Tab */}
            <button
              onClick={() => setActiveTab('invoices')}
              className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors whitespace-nowrap ${
                activeTab === 'invoices'
                  ? 'border-green-500 text-green-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              📄 Invoices
            </button>

            {/* Commented out tabs */}
            {/* <button
              onClick={() => setActiveTab('alerts')}
              className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors whitespace-nowrap ${
                activeTab === 'alerts'
                  ? 'border-red-500 text-red-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              🚨 Alerts
            </button> */}

            {/* <button
              onClick={() => setActiveTab('carriers')}
              className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors whitespace-nowrap ${
                activeTab === 'carriers'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              🚚 Carriers
            </button> */}

            {/* <button
              onClick={() => setActiveTab('monitoring')}
              className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors whitespace-nowrap ${
                activeTab === 'monitoring'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              📊 Monitoring
            </button> */}

            {/* <button
              onClick={() => setActiveTab('history')}
              className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors whitespace-nowrap ${
                activeTab === 'history'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              📋 History
            </button> */}

            {/* <button
              onClick={() => setActiveTab('analytics')}
              className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors whitespace-nowrap ${
                activeTab === 'analytics'
                  ? 'border-purple-500 text-purple-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              📈 Analytics
            </button> */}

            {/* <button
              onClick={() => setActiveTab('settings')}
              className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors whitespace-nowrap ${
                activeTab === 'settings'
                  ? 'border-purple-500 text-purple-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              ⚙️ Settings
            </button> */}
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8">
        {activeTab === 'underwriting' && <UnderwritingDashboard />}
        {activeTab === 'invoices' && <InvoiceManagement />}

        {/* Commented out routes */}
        {/* {activeTab === 'alerts' && <AlertPanel />} */}
        {/* {activeTab === 'carriers' && <CarrierTable />} */}
        {/* {activeTab === 'monitoring' && <MonitoringDashboard />} */}
        {/* {activeTab === 'history' && <AlertHistory />} */}
        {/* {activeTab === 'analytics' && <AnalyticsDashboard />} */}
        {/* {activeTab === 'settings' && (
          <RiskSettingsPanel factoring_company_id="your_company_id" />
        )} */}
      </main>
    </div>
  )
}

export default App