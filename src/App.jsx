import CarrierTable from './components/CarrierTable'

function App() {
  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-6">
          <h1 className="text-3xl font-bold text-gray-900">
            Carrier Risk Dashboard
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Monitor and manage carrier risk scores
          </p>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8">
        <CarrierTable />
      </main>
    </div>
  )
}

export default App

