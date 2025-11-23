import pdfjsLib from 'pdfjs-dist'
import Tesseract from 'tesseract.js'

/**
 * Main invoice parser - delegates to appropriate parser
 */
export async function parseInvoice(file, fileType) {
  try {
    let extractedData = {}
    
    if (fileType === 'application/pdf') {
      extractedData = await parsePDF(file)
    } else if (fileType.startsWith('image/')) {
      extractedData = await parseImage(file)
    } else {
      throw new Error('Unsupported file type. Please upload PDF or image.')
    }
    
    // Standardize extracted data
    const standardized = standardizeInvoiceData(extractedData)
    
    // Calculate extraction confidence
    standardized.extraction_confidence = calculateExtractionConfidence(extractedData)
    
    return standardized
  } catch (error) {
    console.error('Error parsing invoice:', error)
    throw error
  }
}

/**
 * Parse PDF file using pdfjs
 */
async function parsePDF(file) {
  const arrayBuffer = await file.arrayBuffer()
  const pdf = await pdfjsLib.getDocument(arrayBuffer).promise
  
  let fullText = ''
  
  // Extract text from first page (most invoices are single page)
  const page = await pdf.getPage(1)
  const textContent = await page.getTextContent()
  fullText = textContent.items.map(item => item.str).join(' ')
  
  // Extract data from text
  return extractDataFromText(fullText)
}

/**
 * Parse image file using OCR (Tesseract)
 */
async function parseImage(file) {
  const imageUrl = URL.createObjectURL(file)
  
  const { data: { text } } = await Tesseract.recognize(
    imageUrl,
    'eng',
    { logger: m => console.log('OCR Progress:', m) }
  )
  
  return extractDataFromText(text)
}

/**
 * Extract invoice data from raw text
 */
function extractDataFromText(text) {
  const extracted = {
    invoice_number: null,
    invoice_date: null,
    invoice_amount: null,
    due_date: null,
    shipper_name: null,
    carrier_name: null,
    carrier_mc_number: null
  }
  
  // Invoice Number (various patterns)
  let invoiceMatch = text.match(/invoice\s*#?\s*:?\s*([A-Z0-9\-]+)/i)
  if (invoiceMatch) extracted.invoice_number = invoiceMatch[1]
  
  // Invoice Date
  const dateRegex = /(?:invoice\s+)?date\s*:?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i
  let dateMatch = text.match(dateRegex)
  if (dateMatch) {
    extracted.invoice_date = parseDate(dateMatch[1])
  }
  
  // Invoice Amount (look for dollar amounts)
  const amountRegex = /(?:total|amount|due)\s*:?\s*\$?([\d,]+\.?\d{0,2})/i
  let amountMatch = text.match(amountRegex)
  if (amountMatch) {
    extracted.invoice_amount = parseFloat(amountMatch[1].replace(/,/g, ''))
  }
  
  // Due Date
  const dueRegex = /(?:due\s+)?date\s*:?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i
  let dueMatch = text.match(dueRegex)
  if (dueMatch) {
    extracted.due_date = parseDate(dueMatch[1])
  }
  
  // Shipper (often labeled as "FROM", "SHIPPER", or "CUSTOMER")
  const shipperRegex = /(?:shipper|from|customer)\s*:?\s*([A-Za-z\s&]+?)(?:\n|$)/i
  let shipperMatch = text.match(shipperRegex)
  if (shipperMatch) {
    extracted.shipper_name = shipperMatch[1].trim()
  }
  
  // Carrier (look for MC number or "CARRIER" label)
  const mcRegex = /(?:mc\s*#?|mc\s+number)\s*:?\s*([0-9]+)/i
  let mcMatch = text.match(mcRegex)
  if (mcMatch) {
    extracted.carrier_mc_number = mcMatch[1]
  }
  
  // Carrier Name (sometimes near MC number)
  if (mcMatch) {
    // Try to find carrier name near MC number
    const mcIndex = text.indexOf(mcMatch[0])
    const contextStart = Math.max(0, mcIndex - 200)
    const contextEnd = Math.min(text.length, mcIndex + 200)
    const context = text.substring(contextStart, contextEnd)
    
    const carrierNameRegex = /([A-Z][A-Za-z\s&\-\.]+?)(?:mc\s*#|\n|\d{6,})/i
    let carrierNameMatch = context.match(carrierNameRegex)
    if (carrierNameMatch) {
      extracted.carrier_name = carrierNameMatch[1].trim()
    }
  }
  
  return extracted
}

/**
 * Standardize extracted data to consistent format
 */
function standardizeInvoiceData(extracted) {
  return {
    invoice_number: extracted.invoice_number || null,
    invoice_date: extracted.invoice_date || null,
    invoice_amount: extracted.invoice_amount ? Math.round(extracted.invoice_amount * 100) / 100 : null,
    due_date: extracted.due_date || null,
    shipper_name: extracted.shipper_name?.trim() || null,
    carrier_name: extracted.carrier_name?.trim() || null,
    carrier_mc_number: extracted.carrier_mc_number || null
  }
}

/**
 * Parse date string in multiple formats
 */
function parseDate(dateString) {
  if (!dateString) return null
  
  // Try MM/DD/YYYY
  let match = dateString.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4}|\d{2})/)
  if (match) {
    let month = parseInt(match[1])
    let day = parseInt(match[2])
    let year = parseInt(match[3])
    
    // Handle 2-digit years
    if (year < 100) {
      year += year < 30 ? 2000 : 1900
    }
    
    const date = new Date(year, month - 1, day)
    if (!isNaN(date.getTime())) {
      return date.toISOString().split('T')[0]
    }
  }
  
  return null
}

/**
 * Calculate confidence score (0.0 - 1.0) based on how many fields extracted
 */
function calculateExtractionConfidence(extracted) {
  let score = 0
  let totalFields = 0
  
  const fields = [
    'invoice_number',
    'invoice_date',
    'invoice_amount',
    'due_date',
    'shipper_name',
    'carrier_name',
    'carrier_mc_number'
  ]
  
  fields.forEach(field => {
    totalFields++
    if (extracted[field]) score++
  })
  
  // Must have at least invoice amount and carrier info
  if (!extracted.invoice_amount) return 0.3
  if (!extracted.carrier_name && !extracted.carrier_mc_number) return 0.5
  
  return score / totalFields
}
