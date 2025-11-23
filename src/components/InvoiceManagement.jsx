import { useState, useEffect } from 'react'
import InvoiceUploader from './InvoiceUploader'
import InvoiceList from './InvoiceList'

export default function InvoiceManagement() {
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  function handleUploadSuccess() {
    setRefreshTrigger(prev => prev + 1)
  }

  return (
    <div className="space-y-6">
      {/* Upload Section */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-bold text-gray-900 mb-4">Upload Invoice</h2>
        <InvoiceUploader 
          factoring_company_id="default"
          onUploadSuccess={handleUploadSuccess}
        />
      </div>

      {/* Invoice History */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-bold text-gray-900 mb-4">Recent Invoices</h2>
        <InvoiceList refreshTrigger={refreshTrigger} />
      </div>
    </div>
  )
}
