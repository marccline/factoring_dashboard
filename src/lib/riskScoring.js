import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

/**
 * SCORE 1: Authority Status (0-25 points, CRITICAL)
 */
function scoreAuthorityStatus(carrier) {
  let score = 0;
  let factors = [];
  
  // Check common authority from FMCSA data
  if (carrier.common_authority === 'N') {
    score += 25;
    factors.push('No common authority');
  } else if (carrier.common_authority === 'I') {
    score += 20;
    factors.push('Inactive common authority');
  } else if (carrier.common_authority_revocation === 'Y') {
    score += 25;
    factors.push('Common authority in revocation');
  }
  
  // Check contract authority
  if (carrier.contract_authority === 'N') {
    score = Math.max(score, 15);
    factors.push('No contract authority');
  } else if (carrier.contract_authority_revocation === 'Y') {
    score += 15;
    factors.push('Contract authority in revocation');
  }
  
  return { score: Math.min(score, 25), factors };
}

/**
 * SCORE 2: Violations Trend (0-20 points, HIGH WEIGHT)
 * Uses rejected insurance forms as proxy for regulatory friction
 */
async function scoreViolationsTrend(docket) {
  let score = 0;
  let factors = [];
  
  try {
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    
    const { data: rejections, error } = await supabase
      .from('rejected_insurance')
      .select('rejected_date')
      .eq('docket_number', docket)
      .gte('rejected_date', ninetyDaysAgo);
    
    if (error) {
      console.warn('Could not fetch rejection data:', error.message);
      return { score: 0, factors: [] };
    }
    
    const rejectionCount = rejections?.length || 0;
    
    if (rejectionCount >= 5) {
      score = 20;
      factors.push(`${rejectionCount} insurance rejections in past 90 days`);
    } else if (rejectionCount >= 3) {
      score = 12;
      factors.push(`${rejectionCount} insurance rejections in past 90 days`);
    } else if (rejectionCount >= 1) {
      score = 5;
      factors.push(`${rejectionCount} insurance rejections in past 90 days`);
    }
  } catch (err) {
    console.warn('Error in scoreViolationsTrend:', err.message);
  }
  
  return { score, factors };
}

/**
 * SCORE 3: Insurance Gaps/Anomalies (0-20 points, HIGH WEIGHT)
 * Checks for missing coverage and recent policy changes
 */
async function scoreInsuranceAnomalies(carrier, docket) {
  let score = 0;
  let factors = [];
  
  // Check if BIPD coverage is on file (from carriers_fmcsa table)
  const bipdOnFile = carrier.bipd_on_file || 0;
  
  if (!bipdOnFile || bipdOnFile === 0) {
    score += 20;
    factors.push('No BI&PD coverage on file');
    return { score, factors };
  }
  
  // Check if coverage is below requirement
  const bipdRequired = carrier.bipd_required || 0;
  if (bipdRequired && bipdOnFile < bipdRequired) {
    const shortfall = bipdRequired - bipdOnFile;
    score += Math.min(15, Math.ceil((shortfall / bipdRequired) * 15));
    factors.push(`Insurance shortfall: ${shortfall}k below required`);
  }
  
  // Check for recent policy changes using insurance_history
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    
    const { data: recentPolicies, error } = await supabase
      .from('insurance_history')
      .select('cancel_effective_date')
      .eq('docket_number', docket)
      .gte('cancel_effective_date', thirtyDaysAgo);
    
    if (error) {
      console.warn('Could not fetch insurance history:', error.message);
    } else if (recentPolicies && recentPolicies.length >= 2) {
      score += 8;
      factors.push('Multiple recent policy cancellations');
    }
  } catch (err) {
    console.warn('Error checking insurance history:', err.message);
  }
  
  return { score: Math.min(score, 20), factors };
}

/**
 * SCORE 4: Insurance Coverage Gaps (0-15 points, MEDIUM)
 * Analyzes gaps between policy cancellation and next effective date
 */
async function scoreInsuranceGaps(docket) {
  let score = 0;
  let factors = [];
  
  try {
    const { data: policies, error } = await supabase
      .from('actpend_insurance')
      .select('effective_date, cancel_effective_date')
      .eq('docket_number', docket)
      .order('effective_date', { ascending: true });
    
    if (error) {
      console.warn('Could not fetch insurance policies:', error.message);
      return { score: 0, factors: [] };
    }
    
    if (policies && policies.length > 1) {
      // Check for gaps between consecutive policies
      for (let i = 0; i < policies.length - 1; i++) {
        if (!policies[i].cancel_effective_date || !policies[i + 1].effective_date) {
          continue;
        }
        
        const endDate = new Date(policies[i].cancel_effective_date);
        const nextStartDate = new Date(policies[i + 1].effective_date);
        const gapDays = Math.floor((nextStartDate - endDate) / (1000 * 60 * 60 * 24));
        
        if (gapDays > 0) {
          score += Math.min(15, Math.ceil((gapDays / 365) * 15));
          factors.push(`${gapDays}-day coverage gap detected`);
          break;
        }
      }
    }
  } catch (err) {
    console.warn('Error in scoreInsuranceGaps:', err.message);
  }
  
  return { score: Math.min(score, 15), factors };
}

/**
 * SCORE 5: Revocation Risk (0-15 points, CRITICAL)
 * Checks for active and recent revocations
 */
async function scoreRevocationRisk(docket) {
  let score = 0;
  let factors = [];
  
  try {
    // Check for active revocations in revocations table
    const { data: activeRevocations, error: revError } = await supabase
      .from('revocations')
      .select('revocation_type, effective_date')
      .eq('docket_number', docket);
    
    if (revError) {
      console.warn('Could not fetch revocations:', revError.message);
    } else if (activeRevocations && activeRevocations.length > 0) {
      score = 15;
      factors.push('Current revocation action in progress');
      return { score, factors };
    }
    
    // Check for recent revocations in authority_history
    const oneYearAgo = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    
    // Try to fetch with flexible column handling
    const { data: recentRevocations, error: authError } = await supabase
      .from('authority_history')
      .select('*')
      .eq('docket_number', docket)
      .gte('final_authority_served_date', oneYearAgo);
    
    if (authError) {
      console.warn('Could not fetch authority history:', authError.message);
    } else if (recentRevocations && recentRevocations.length > 0) {
      // Check if any have "REVOKED" in available fields
      const hasRevocation = recentRevocations.some(r => {
        // Try multiple possible column names
        const description = r.final_authority_action_description || 
                           r.final_authority_action || 
                           r.description || 
                           '';
        return description && description.toUpperCase().includes('REVOKED');
      });
      
      if (hasRevocation) {
        score = 10;
        factors.push('Revocation within past 12 months');
      }
    }
  } catch (err) {
    console.warn('Error in scoreRevocationRisk:', err.message);
  }
  
  return { score, factors };
}

/**
 * SCORE 6: Regulatory Filing Status (0-5 points, LOW)
 * Checks if insurance filings were rejected by FMCSA
 */
async function scoreRegulatoryStatus(docket) {
  let score = 0;
  let factors = [];
  
  try {
    const { data: rejections, error } = await supabase
      .from('rejected_insurance')
      .select('rejected_date, rejected_reason')
      .eq('docket_number', docket);
    
    if (error) {
      console.warn('Could not fetch regulatory status:', error.message);
      return { score: 0, factors: [] };
    }
    
    if (rejections && rejections.length > 0) {
      const filingErrors = rejections.filter(r => 
        r.rejected_reason && r.rejected_reason.toLowerCase().includes('not in system')
      );
      
      if (filingErrors.length > 0) {
        score = 5;
        factors.push('Insurance filing issues with FMCSA');
      }
    }
  } catch (err) {
    console.warn('Error in scoreRegulatoryStatus:', err.message);
  }
  
  return { score, factors };
}

/**
 * COMPOSITE RISK SCORE CALCULATION
 * Uses all 6 scoring components to generate overall risk assessment
 */
export async function calculateRiskScore(docket) {
  try {
    console.log('Calculating risk score for docket:', docket);
    
    // Fetch carrier from carriers_fmcsa
    const { data: carrier, error } = await supabase
      .from('carriers_fmcsa')
      .select('*')
      .eq('docket_number', docket)
      .single();
    
    if (error || !carrier) {
      console.error('Carrier not found:', docket, error);
      throw new Error(`Carrier not found for docket ${docket}`);
    }
    
    console.log('Carrier data retrieved:', carrier.legal_name);
    
    // Calculate all scoring components in parallel for performance
    const [authorityScore, violationsScore, anomaliesScore, gapsScore, revocationScore, regulatoryScore] = 
      await Promise.all([
        Promise.resolve(scoreAuthorityStatus(carrier)),
        scoreViolationsTrend(docket),
        scoreInsuranceAnomalies(carrier, docket),
        scoreInsuranceGaps(docket),
        scoreRevocationRisk(docket),
        scoreRegulatoryStatus(docket)
      ]);
    
    // Weighted sum (total = 100 points)
    const totalScore = 
      authorityScore.score * 1.0 +    // 25 points max
      violationsScore.score +          // 20 points max
      anomaliesScore.score +           // 20 points max
      gapsScore.score +                // 15 points max
      revocationScore.score +          // 15 points max
      regulatoryScore.score;           // 5 points max
    
    // Compile all risk factors
    const allFactors = [
      ...authorityScore.factors,
      ...violationsScore.factors,
      ...anomaliesScore.factors,
      ...gapsScore.factors,
      ...revocationScore.factors,
      ...regulatoryScore.factors
    ];
    
    // Determine risk rating based on total score
    let riskRating;
    if (totalScore >= 70) {
      riskRating = 'CRITICAL';
    } else if (totalScore >= 50) {
      riskRating = 'HIGH';
    } else if (totalScore >= 25) {
      riskRating = 'MEDIUM';
    } else {
      riskRating = 'LOW';
    }
    
    // Generate actionable recommendations
    const recommendations = generateRecommendations(allFactors, riskRating);
    
    const result = {
      docket_number: docket,
      usdot_number: carrier.usdot_number,
      carrier_legal_name: carrier.legal_name,
      authority_status_score: authorityScore.score,
      violations_trend_score: violationsScore.score,
      insurance_anomalies_score: anomaliesScore.score,
      insurance_gaps_score: gapsScore.score,
      revocation_risk_score: revocationScore.score,
      regulatory_filing_score: regulatoryScore.score,
      total_risk_score: Math.round(totalScore),
      risk_rating: riskRating,
      risk_factors: allFactors.length > 0 ? allFactors : ['Standard risk profile'],
      recommendations: recommendations,
      data_freshness_date: new Date().toISOString().split('T')[0]
    };
    
    console.log('Risk score calculated successfully:', result.docket_number, result.risk_rating);
    return result;
  } catch (error) {
    console.error('Error calculating risk score:', error);
    throw error;
  }
}

/**
 * Generate actionable recommendations based on risk factors and rating
 */
function generateRecommendations(factors, riskRating) {
  const recommendations = [];
  const factorText = factors.join(' | ').toLowerCase();
  
  if (riskRating === 'CRITICAL') {
    recommendations.push('URGENT: Escalate to risk committee immediately');
    recommendations.push('Review all active contracts with this carrier');
    recommendations.push('Consider suspension of further credit');
  }
  
  if (riskRating === 'HIGH') {
    recommendations.push('Enhanced due diligence required before proceeding');
    recommendations.push('Schedule immediate review with underwriting team');
  }
  
  if (factorText.includes('no BI&PD') || factorText.includes('coverage')) {
    recommendations.push('Request current proof of insurance immediately');
    recommendations.push('Do not proceed with funding until insurance verified');
  }
  
  if (factorText.includes('revocation') || factorText.includes('no authority')) {
    recommendations.push('Verify current operating authority status directly with FMCSA');
    recommendations.push('Do not extend any new credit until authority is confirmed');
  }
  
  if (factorText.includes('rejection')) {
    recommendations.push('Contact carrier to understand insurance compliance issues');
    recommendations.push('Require insurance clearance letter before proceeding');
  }
  
  if (factorText.includes('gap')) {
    recommendations.push('Confirm current insurance is active and continuous');
    recommendations.push('Add gap insurance verification to underwriting checklist');
  }
  
  if (recommendations.length === 0) {
    if (riskRating === 'LOW') {
      recommendations.push('Proceed with standard approval process');
      recommendations.push('Quarterly monitoring recommended');
    } else if (riskRating === 'MEDIUM') {
      recommendations.push('Standard underwriting review recommended');
      recommendations.push('Schedule semi-annual account review');
    }
  }
  
  return recommendations;
}

/**
 * Mass Calculate Risk Scores for All Carriers
 * Useful for batch processing and analytics
 */
export async function calculateRiskScoresForAllCarriers() {
  console.log('Starting risk score calculation for all carriers...');
  
  try {
    const { data: carriers, error } = await supabase
      .from('carriers_fmcsa')
      .select('docket_number');
    
    if (error) throw error;
    
    const scores = [];
    let processed = 0;
    const total = carriers?.length || 0;
    
    for (const carrier of carriers) {
      try {
        const score = await calculateRiskScore(carrier.docket_number);
        if (score) {
          scores.push(score);
          processed++;
          
          if (processed % 100 === 0) {
            console.log(`Processed ${processed}/${total} carriers`);
          }
        }
      } catch (err) {
        console.error(`Error scoring ${carrier.docket_number}:`, err.message);
      }
    }
    
    // Optional: Upsert all scores to database if you have a risk_scores table
    if (scores.length > 0) {
      console.log(`Calculated ${scores.length} risk scores`);
    }
    
    return scores;
  } catch (error) {
    console.error('Error in calculateRiskScoresForAllCarriers:', error);
    throw error;
  }
}