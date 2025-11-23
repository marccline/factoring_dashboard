import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { format } from 'date-fns'
import { CheckCircle, XCircle, Clock } from 'lucide-react'

export default function InvoiceList({ refreshTrigger }) {
  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadInvoices()
  }, [refreshTrigger])

  async function loadInvoices() {
    setLoading(true)
    try {
      const { data } = await supabase
        .from('invoices')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20)
      
      setInvoices(data || [])
    } catch (error) {
      console.error('Error loading invoices:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
  }

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700">Date</th>
            <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700">Invoice #</th>
            <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700">Amount</th>
            <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700">Carrier</th>
            <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700">Risk</th>
            <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200">
          {invoices.map(invoice => (
            <tr key={invoice.id} className="hover:bg-gray-50">
              <td className="px-6 py-4 text-sm text-gray-600">
                {format(new Date(invoice.created_at), 'MMM dd')}
              </td>
              <td className="px-6 py-4 text-sm font-medium text-gray-900">
                {invoice.invoice_number || 'N/A'}
              </td>
              <td className="px-6 py-4 text-sm text-gray-900">
                ${invoice.invoice_amount?.toFixed(2) || '0.00'}
              </td>
              <td className="px-6 py-4 text-sm text-gray-700">
                {invoice.carrier_name || 'Unknown'}
              </td>
              <td className="px-6 py-4 text-sm">
                <span className={`px-2 py-1 rounded text-xs font-semibold ${
                  invoice.carrier_default_probability >= 0.75 ? 'bg-red-100 text-red-800' :
                  invoice.carrier_default_probability >= 0.50 ? 'bg-orange-100 text-orange-800' :
                  'bg-green-100 text-green-800'
                }`}>
                  {Math.round((invoice.carrier_default_probability || 0) * 100)}%
                </span>
              </td>
              <td className="px-6 py-4 text-sm">
                {invoice.status === 'approved' && (
                  <div className="flex items-center gap-2 text-green-700">
                    <CheckCircle className="w-4 h-4" />
                    Approved
                  </div>
                )}
                {invoice.status === 'declined' && (
                  <div className="flex items-center gap-2 text-red-700">
                    <XCircle className="w-4 h-4" />
                    Declined
                  </div>
                )}
                {invoice.status === 'pending_review' && (
                  <div className="flex items-center gap-2 text-yellow-700">
                    <Clock className="w-4 h-4" />
                    Pending
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
