import { useState, useCallback } from 'react'
import { useDropzone } from 'react-dropzone'
import { Upload, CheckCircle, AlertCircle, Loader } from 'lucide-react'

export default function InvoiceUploader({ factoring_company_id, onUploadSuccess }) {
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadedInvoice, setUploadedInvoice] = useState(null)
  const [error, setError] = useState(null)

  const onDrop = useCallback(acceptedFiles => {
    if (acceptedFiles.length === 0) return
    
    const file = acceptedFiles[0]
    uploadInvoice(file)
  }, [factoring_company_id])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'image/*': ['.jpeg', '.jpg', '.png', '.webp']
    },
    maxSize: 10 * 1024 * 1024, // 10MB
    disabled: isUploading
  })

  async function uploadInvoice(file) {
    setError(null)
    setIsUploading(true)
    setUploadProgress(0)

    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('factoring_company_id', factoring_company_id)

      // Simulate progress (actual progress would come from server)
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => Math.min(prev + 10, 90))
      }, 300)

      const response = await fetch('/api/invoices/upload', {
        method: 'POST',
        body: formData
      })

      clearInterval(progressInterval)
      setUploadProgress(100)

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Upload failed')
      }

      const data = await response.json()
      setUploadedInvoice(data)
      
      if (onUploadSuccess) {
        onUploadSuccess(data)
      }

      // Reset after 3 seconds
      setTimeout(() => {
        setUploadProgress(0)
        setUploadedInvoice(null)
      }, 3000)
    } catch (err) {
      console.error('Upload error:', err)
      setError(err.message)
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Upload Area */}
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
          isDragActive
            ? 'border-blue-500 bg-blue-50'
            : 'border-gray-300 bg-gray-50 hover:border-gray-400'
        } ${isUploading ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <input {...getInputProps()} />
        
        <Upload className="w-12 h-12 mx-auto text-gray-400 mb-3" />
        
        <p className="text-lg font-medium text-gray-900">
          {isDragActive ? 'Drop invoice here' : 'Drag invoice here or click to select'}
        </p>
        <p className="text-sm text-gray-600 mt-1">
          Accepted: PDF, JPG, PNG (Max 10MB)
        </p>
      </div>

      {/* Progress */}
      {isUploading && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex items-center gap-3 mb-2">
            <Loader className="w-5 h-5 text-blue-600 animate-spin" />
            <span className="text-sm font-medium text-blue-900">
              Processing invoice...
            </span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-blue-600 h-2 rounded-full transition-all"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Success */}
      {uploadedInvoice && !isUploading && (
        <InvoiceSummary invoice={uploadedInvoice} />
      )}

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
          <div>
            <p className="font-medium text-red-900">Upload Failed</p>
            <p className="text-sm text-red-700 mt-1">{error}</p>
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Display extracted invoice data and carrier risk profile
 */
function InvoiceSummary({ invoice }) {
  const { extracted, carrier } = invoice

  return (
    <div className="bg-green-50 border border-green-200 rounded-lg p-6 space-y-4">
      <div className="flex items-start gap-3 mb-4">
        <CheckCircle className="w-6 h-6 text-green-600 flex-shrink-0" />
        <div>
          <p className="font-semibold text-green-900">Invoice Uploaded Successfully</p>
          <p className="text-sm text-green-700">Data extracted and carrier verified</p>
        </div>
      </div>

      {/* Extracted Data */}
      <div className="grid grid-cols-2 gap-4 bg-white p-4 rounded">
        <div>
          <p className="text-xs text-gray-600">Invoice Number</p>
          <p className="font-medium text-gray-900">{extracted.invoice_number || 'N/A'}</p>
        </div>
        <div>
          <p className="text-xs text-gray-600">Amount</p>
          <p className="font-medium text-gray-900">
            ${extracted.invoice_amount?.toFixed(2) || 'N/A'}
          </p>
        </div>
        <div>
          <p className="text-xs text-gray-600">Invoice Date</p>
          <p className="font-medium text-gray-900">{extracted.invoice_date || 'N/A'}</p>
        </div>
        <div>
          <p className="text-xs text-gray-600">Due Date</p>
          <p className="font-medium text-gray-900">{extracted.due_date || 'N/A'}</p>
        </div>
        <div className="col-span-2">
          <p className="text-xs text-gray-600">Shipper</p>
          <p className="font-medium text-gray-900">{extracted.shipper_name || 'N/A'}</p>
        </div>
      </div>

      {/* Carrier Match */}
      {carrier ? (
        <CarrierRiskCard carrier={carrier} />
      ) : (
        <div className="bg-yellow-50 border border-yellow-200 rounded p-4">
          <p className="text-sm text-yellow-800">
            ⚠️ Could not automatically match to a carrier. Please verify:
          </p>
          <p className="text-sm text-yellow-700 mt-2">
            <strong>Carrier:</strong> {extracted.carrier_name || 'Not extracted'} 
            {extracted.carrier_mc_number && ` (MC#: ${extracted.carrier_mc_number})`}
          </p>
        </div>
      )}
    </div>
  )
}

/**
 * Display carrier risk profile
 */
function CarrierRiskCard({ carrier }) {
  const getRiskColor = () => {
    if (carrier.default_probability >= 0.75) return 'bg-red-100 text-red-900'
    if (carrier.default_probability >= 0.50) return 'bg-orange-100 text-orange-900'
    if (carrier.default_probability >= 0.30) return 'bg-yellow-100 text-yellow-900'
    return 'bg-green-100 text-green-900'
  }

  return (
    <div className={`p-4 rounded ${getRiskColor()}`}>
      <p className="font-semibold mb-3">Carrier Risk Profile</p>
      
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <p className="opacity-75">Carrier</p>
          <p className="font-medium">{carrier.name}</p>
        </div>
        <div>
          <p className="opacity-75">MC#</p>
          <p className="font-medium">{carrier.mc_number}</p>
        </div>
        <div>
          <p className="opacity-75">Default Risk</p>
          <p className="font-bold text-lg">
            {Math.round(carrier.default_probability * 100)}%
          </p>
        </div>
        <div>
          <p className="opacity-75">Risk Score</p>
          <p className="font-bold text-lg">{carrier.risk_score}</p>
        </div>
      </div>

      <div className="mt-3 p-3 bg-white bg-opacity-50 rounded text-sm">
        <p className="font-medium mb-1">Recommendation:</p>
        <p className="opacity-90">
          {carrier.default_probability >= 0.75 
            ? "⛔ High risk - Consider declining or reducing exposure"
            : carrier.default_probability >= 0.50
            ? "⚠️ Elevated risk - Tighten verification"
            : "✅ Acceptable risk - Proceed with normal review"}
        </p>
      </div>
    </div>
  )
}
