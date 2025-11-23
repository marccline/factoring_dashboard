import { supabase } from '../lib/supabase'

/**
 * Match extracted carrier data to a carrier in database
 */
export async function matchCarrier(carrierData) {
  const { carrier_name, carrier_mc_number } = carrierData
  
  // Try exact match first by MC number
  if (carrier_mc_number) {
    const { data } = await supabase
      .from('carriers')
      .select('*')
      .eq('mc_number', carrier_mc_number)
      .single()
    
    if (data) {
      return {
        carrier: data,
        confidence: 0.99,
        matchType: 'mc_number_exact'
      }
    }
  }
  
  // Try fuzzy match by name
  if (carrier_name) {
    const { data: candidates } = await supabase
      .from('carriers')
      .select('*')
      .ilike('company_name', `%${carrier_name}%`)
      .limit(5)
    
    if (candidates && candidates.length > 0) {
      // Find best match using string similarity
      const best = candidates.reduce((prev, current) => {
        const prevScore = calculateSimilarity(carrier_name, prev.company_name)
        const currentScore = calculateSimilarity(carrier_name, current.company_name)
        return currentScore > prevScore ? current : prev
      })
      
      const similarity = calculateSimilarity(carrier_name, best.company_name)
      
      return {
        carrier: best,
        confidence: similarity,
        matchType: 'name_fuzzy'
      }
    }
  }
  
  // No match found
  return {
    carrier: null,
    confidence: 0,
    matchType: 'no_match'
  }
}

/**
 * Calculate string similarity (0.0 - 1.0)
 */
function calculateSimilarity(str1, str2) {
  const s1 = str1.toLowerCase().trim()
  const s2 = str2.toLowerCase().trim()
  
  if (s1 === s2) return 1.0
  
  // Levenshtein distance approach (simplified)
  const longer = s1.length > s2.length ? s1 : s2
  const shorter = s1.length > s2.length ? s2 : s1
  
  if (longer.length === 0) return 1.0
  
  const editDistance = levenshtein(longer, shorter)
  return 1.0 - (editDistance / longer.length)
}

/**
 * Levenshtein distance (edit distance between strings)
 */
function levenshtein(a, b) {
  const matrix = []
  
  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i]
  }
  
  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j
  }
  
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1]
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        )
      }
    }
  }
  
  return matrix[b.length][a.length]
}
