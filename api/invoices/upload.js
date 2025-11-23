import { supabase } from '../../lib/supabase'
import { parseInvoice } from '../../services/invoiceParser'
import { matchCarrier } from '../../services/carrierMatcher'
import { getCurrentUserId } from '../../lib/supabase'

export async function POST(req) {
  try {
    const formData = await req.formData()
    const file = formData.get('file')
    const factoring_company_id = formData.get('factoring_company_id')
    
    if (!file) {
      return new Response(JSON.stringify({ error: 'No file provided' }), { 
        status: 400 
      })
    }
    
    // Validate file type and size
    const validTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
    if (!validTypes.includes(file.type)) {
      return new Response(JSON.stringify({ 
        error: 'Invalid file type. Please upload PDF or image.' 
      }), { status: 400 })
    }
    
    if (file.size > 10 * 1024 * 1024) { // 10MB max
      return new Response(JSON.stringify({ 
        error: 'File too large. Maximum 10MB.' 
      }), { status: 400 })
    }
    
    // Step 1: Upload file to Supabase Storage
    const fileName = `${Date.now()}_${file.name}`
    const filePath = `invoices/${factoring_company_id}/${fileName}`
    
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('invoices')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false
      })
    
    if (uploadError) {
      throw new Error(`Upload failed: ${uploadError.message}`)
    }
    
    // Step 2: Parse invoice (extract data)
    const extractedData = await parseInvoice(file, file.type)
    
    // Step 3: Match carrier
    const { carrier, confidence: carrierConfidence } = await matchCarrier(extractedData)
    
    // Step 4: Get carrier risk data
    let carrierRiskData = {}
    if (carrier) {
      // Fetch latest prediction for this carrier
      const { data: prediction } = await supabase
        .from('carrier_predictions')
        .select('default_probability, default_risk_level')
        .eq('carrier_id', carrier.id)
        .order('prediction_date', { ascending: false })
        .limit(1)
        .single()
      
      carrierRiskData = prediction || {}
    }
    
    // Step 5: Create invoice record
    const userId = getCurrentUserId()
    
    const { data: invoiceRecord, error: recordError } = await supabase
      .from('invoices')
      .insert([{
        user_id: userId,
        factoring_company_id,
        file_name: file.name,
        file_path: filePath,
        file_size: file.size,
        file_type: file.type,
        
        // Extracted data
        invoice_number: extractedData.invoice_number,
        invoice_date: extractedData.invoice_date,
        invoice_amount: extractedData.invoice_amount,
        due_date: extractedData.due_date,
        shipper_name: extractedData.shipper_name,
        carrier_name: extractedData.carrier_name,
        carrier_mc_number: extractedData.carrier_mc_number,
        
        // Confidence
        extraction_confidence: extractedData.extraction_confidence,
        carrier_match_confidence: carrierConfidence,
        requires_manual_review: extractedData.extraction_confidence < 0.6 || carrierConfidence < 0.7,
        
        // Carrier data
        carrier_id: carrier?.id || null,
        carrier_default_probability: carrierRiskData.default_probability || null,
        carrier_risk_score: carrier?.risk_score || null,
        carrier_risk_level: carrierRiskData.default_risk_level || null,
        
        status: 'pending_review'
      }])
      .select()
    
    if (recordError) {
      throw new Error(`Database error: ${recordError.message}`)
    }
    
    return new Response(JSON.stringify({
      success: true,
      invoice: invoiceRecord[0],
      extracted: extractedData,
      carrier: carrier ? {
        id: carrier.id,
        name: carrier.company_name,
        mc_number: carrier.mc_number,
        risk_score: carrier.risk_score,
        default_probability: carrierRiskData.default_probability
      } : null
    }), { 
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    })
  } catch (error) {
    console.error('Invoice upload error:', error)
    return new Response(JSON.stringify({ 
      error: error.message 
    }), { 
      status: 500 
    })
  }
}
